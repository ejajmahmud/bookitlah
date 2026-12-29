import { q, q1, tx, type Queryable } from "@/lib/db";
import { hasFeature } from "@/lib/plans";
import { redeemPromo, validatePromo } from "@/lib/promo";
import { addDays, instantOf, myNow, normPhone, randomCode, weekdayOf } from "@/lib/util";

/** Lock granularity in minutes. Slot lengths and service durations are multiples of this. */
export const GRID = 15;
export const HOLD_MINUTES = 15;
export const MAX_ADVANCE_DAYS = 60;
export const WALKIN_NAME = "Walk-in";

export class BookingError extends Error {
  constructor(public code: "SLOT_TAKEN" | "CLOSED" | "PAST" | "INVALID" | "NOT_FOUND" | "TOO_LATE" | "PROMO") {
    super(code);
  }
}

export type OpenHours = Record<string, [number, number][]>;

export const DEFAULT_HOURS: OpenHours = Object.fromEntries(
  [0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [[600, 1320]]])
) as OpenHours;

export function intervalsFor(outlet: any, date: string): [number, number][] {
  const hours = (outlet.open_hours ?? {}) as OpenHours;
  return (hours[String(weekdayOf(date))] ?? []).filter((iv) => Array.isArray(iv) && iv[1] > iv[0]);
}

function roundTo10(cents: number) {
  return Math.round(cents / 10) * 10;
}

/** Price of a service at a given start time, after any peak or off-peak rule. */
export function priceAt(service: any, rules: any[], date: string, startMin: number) {
  const wd = weekdayOf(date);
  const rule = rules.find(
    (r) => r.active && (r.days as number[]).includes(wd) && startMin >= r.start_min && startMin < r.end_min
  );
  // Friday to Sunday may carry its own price.
  const base = (service.weekend_price_cents != null && [5, 6, 0].includes(wd) ? service.weekend_price_cents : service.price_cents) as number;
  if (!rule) return { cents: base, rule: null as any };
  return { cents: Math.max(0, roundTo10(base * (1 + rule.adjust_pct / 100))), rule };
}

/** What the customer pays online when booking. Launch offer venues take the full price online. */
export function depositFor(outlet: any, priceCents: number, business?: { plan: string }) {
  if (!outlet.gateway_active) return 0;
  if (business?.plan === "launch") return priceCents;
  const v = outlet.deposit_value as number;
  const d = outlet.deposit_type === "fixed" ? v * 100 : Math.round((priceCents * v) / 100);
  return Math.min(priceCents, Math.max(0, d));
}

function gridSlots(startMin: number, endMin: number) {
  const out: number[] = [];
  for (let m = startMin; m < endMin; m += GRID) out.push(m);
  return out;
}

async function resourcesFor(db: Queryable, outletId: string, service: any, onlineOnly = false) {
  let rows = await db.query<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [outletId]);
  // A court kept for walk-ins is never offered to customers booking for themselves.
  if (onlineOnly) rows = rows.filter((r) => r.online !== false);
  return service?.resource_kind ? rows.filter((r) => r.kind === service.resource_kind) : rows;
}

export interface WalkinWindow { resource_id: string | null; days: number[]; start_min: number; end_min: number }

export async function walkinWindows(db: Queryable, outletId: string) {
  return db.query<WalkinWindow>("SELECT resource_id, days, start_min, end_min FROM walkin_windows WHERE outlet_id = $1", [outletId]);
}

/** True when a time on a court falls in hours the venue keeps for walk-ins, so it cannot be booked online. */
export function walkinOnly(windows: WalkinWindow[], resourceId: string, date: string, startMin: number, endMin: number) {
  const wd = weekdayOf(date);
  return windows.some((w) => (w.resource_id == null || w.resource_id === resourceId) && (w.days ?? []).includes(wd) && startMin < w.end_min && endMin > w.start_min);
}

/** Release slots held by unpaid online bookings whose hold has run out. */
export async function releaseExpiredHolds(db: Queryable = { query: q }) {
  const stale = await db.query<{ id: string; outlet_id: string; promo_code: string }>(
    `UPDATE bookings SET status = 'expired', cancelled_at = now()
     WHERE status = 'pending' AND hold_expires_at IS NOT NULL AND hold_expires_at < now() RETURNING id, outlet_id, promo_code`
  );
  if (stale.length) await db.query("DELETE FROM booking_slots WHERE booking_id = ANY($1)", [stale.map((s) => s.id)]);
  // An unpaid hold that ran out gives its promo use back, so abandoned checkouts cannot exhaust a limited code.
  for (const s of stale) {
    if (s.promo_code) await db.query("UPDATE promo_codes SET used = GREATEST(used - 1, 0) WHERE outlet_id = $1 AND code = $2", [s.outlet_id, s.promo_code]);
  }
  return stale.length;
}

export interface Slot {
  start: number;
  end: number;
  cents: number;
  peak: number; // adjust pct, 0 when no rule
  free: string[]; // resource ids
}

/** Free start times for a service on a date. */
export async function availability(outlet: any, service: any, date: string, business: any, opts: { counter?: boolean } = {}): Promise<Slot[]> {
  const now = myNow();
  if (date < now.date || date > addDays(now.date, MAX_ADVANCE_DAYS)) return [];
  await releaseExpiredHolds();
  const resources = await resourcesFor({ query: q }, outlet.id, service, !opts.counter);
  if (resources.length === 0) return [];
  const windows = opts.counter ? [] : await walkinWindows({ query: q }, outlet.id);
  const ids = resources.map((r) => r.id);
  const taken = await q<{ resource_id: string; slot_min: number }>(
    "SELECT resource_id, slot_min FROM booking_slots WHERE date = $1 AND resource_id = ANY($2)",
    [date, ids]
  );
  const busy = new Map<string, Set<number>>();
  for (const t of taken) {
    if (!busy.has(t.resource_id)) busy.set(t.resource_id, new Set());
    busy.get(t.resource_id)!.add(t.slot_min);
  }
  const rules = hasFeature(business, "peak_pricing")
    ? await q<any>("SELECT * FROM price_rules WHERE outlet_id = $1 AND active ORDER BY start_min", [outlet.id])
    : [];
  const step = Math.max(GRID, outlet.slot_minutes as number);
  const dur = service.duration_min as number;
  const slots: Slot[] = [];
  for (const [open, close] of intervalsFor(outlet, date)) {
    for (let start = open; start + dur <= close; start += step) {
      if (date === now.date && start <= now.minutes) continue;
      const need = gridSlots(start, start + dur);
      const free = ids.filter((id) => !need.some((m) => busy.get(id)?.has(m)) && !walkinOnly(windows, id, date, start, start + dur));
      if (free.length === 0) continue;
      const p = priceAt(service, rules, date, start);
      slots.push({ start, end: start + dur, cents: p.cents, peak: p.rule?.adjust_pct ?? 0, free });
    }
  }
  return slots;
}

/**
 * Find or create the customer behind a booking or sale.
 * `trusted` is for details typed in by venue staff. Details typed into the public booking page are not trusted:
 * they can fill blanks on a matching record but never overwrite it, and never attach it to a signed-in account
 * unless the email already matches. A phone match with a different email gets a separate record, so one person
 * cannot redirect another's tickets by booking with their number.
 */
export async function upsertCustomer(
  db: Queryable,
  businessId: string,
  c: { name: string; phone?: string; email?: string; userId?: string | null },
  trusted = false
) {
  const phone = normPhone(c.phone ?? "");
  const email = (c.email ?? "").trim().toLowerCase();
  const fresh = () => insertCustomer(db, businessId, c.name, phone, email, c.userId ?? null);
  let row: any = null;
  // A walk-in who gives no details shares one "Walk-in" record, so the customer list does not fill with blanks.
  if (trusted && !phone && !email && c.name.trim() === WALKIN_NAME) {
    row = (await db.query("SELECT * FROM customers WHERE business_id = $1 AND name = $2 AND phone = '' AND email = '' ORDER BY created_at LIMIT 1", [businessId, WALKIN_NAME]))[0];
    return row ?? fresh();
  }
  if (phone) row = (await db.query("SELECT * FROM customers WHERE business_id = $1 AND phone = $2 ORDER BY created_at LIMIT 1", [businessId, phone]))[0];
  if (!trusted && row && row.email && email && row.email !== email) {
    row = (await db.query("SELECT * FROM customers WHERE business_id = $1 AND phone = $2 AND email = $3 LIMIT 1", [businessId, phone, email]))[0] ?? null;
    if (!row) return fresh();
  }
  if (!row && email) row = (await db.query("SELECT * FROM customers WHERE business_id = $1 AND email = $2 ORDER BY created_at LIMIT 1", [businessId, email]))[0];
  if (!trusted && row && row.phone && phone && row.phone !== phone) return fresh();
  if (!row) return fresh();
  if (trusted) {
    return (
      await db.query(
        `UPDATE customers SET name = CASE WHEN $2 <> '' THEN $2 ELSE name END, email = CASE WHEN $3 <> '' THEN $3 ELSE email END,
           phone = CASE WHEN $4 <> '' THEN $4 ELSE phone END WHERE id = $1 RETURNING *`,
        [row.id, c.name.trim(), email, phone]
      )
    )[0];
  }
  const mayLink = Boolean(email) && (row.email === email || !row.email);
  return (
    await db.query(
      `UPDATE customers SET name = CASE WHEN name = '' OR name = 'Guest' THEN $2 ELSE name END, email = CASE WHEN email = '' THEN $3 ELSE email END,
         phone = CASE WHEN phone = '' THEN $4 ELSE phone END, user_id = CASE WHEN $6 THEN COALESCE(user_id, $5) ELSE user_id END WHERE id = $1 RETURNING *`,
      [row.id, c.name.trim() || "Guest", email, phone, c.userId ?? null, mayLink]
    )
  )[0];
}

async function insertCustomer(db: Queryable, businessId: string, name: string, phone: string, email: string, userId: string | null) {
  return (await db.query("INSERT INTO customers (business_id, user_id, name, phone, email) VALUES ($1, $2, $3, $4, $5) RETURNING *", [businessId, userId, name.trim() || "Guest", phone, email]))[0];
}

export interface NewBooking {
  outlet: any;
  business: any;
  serviceId: string;
  date: string;
  startMin: number;
  resourceId?: string | null;
  memberId?: string | null;
  customer: { name: string; phone?: string; email?: string; userId?: string | null };
  /** "counter_qr" is a walk-in who booked on their own phone from the QR at the counter. */
  source: "online" | "counter" | "whatsapp" | "api" | "counter_qr";
  addonIds?: string[];
  notes?: string;
  /** Number of people, for a service priced per person. */
  pax?: number;
  /** Counter staff may override the computed price. */
  priceCentsOverride?: number | null;
  /** Promo code typed by the customer. Ignored for counter bookings. */
  promoCode?: string;
  /** Staff booking an event may go further ahead than the normal booking window. */
  maxAdvanceDays?: number;
  /** A charge worked out by the server, such as the fee for a rented item. Never taken from a form. */
  extra?: { name: string; cents: number } | null;
}

function isUniqueViolation(err: unknown) {
  return (err as any)?.code === "23505";
}

/**
 * Create a booking and lock its slots in one transaction.
 * The primary key on booking_slots makes a double sale impossible, online or at the counter.
 */
export async function createBooking(input: NewBooking) {
  const { outlet, business, date, startMin } = input;
  if (!Number.isInteger(startMin) || startMin % GRID !== 0) throw new BookingError("INVALID");
  const now = myNow();
  if (date < now.date || (date === now.date && startMin + GRID <= now.minutes && input.source !== "counter")) throw new BookingError("PAST");
  const horizon = input.source === "counter" && input.maxAdvanceDays ? Math.max(MAX_ADVANCE_DAYS, Math.min(730, input.maxAdvanceDays)) : MAX_ADVANCE_DAYS;
  if (date > addDays(now.date, horizon)) throw new BookingError("INVALID");

  try {
    return await tx(async (db) => {
      await releaseExpiredHolds(db);
      const service = (await db.query<any>("SELECT * FROM services WHERE id = $1 AND outlet_id = $2 AND active", [input.serviceId, outlet.id]))[0];
      if (!service) throw new BookingError("NOT_FOUND");
      const endMin = startMin + service.duration_min;
      if (!intervalsFor(outlet, date).some(([o, c]) => startMin >= o && endMin <= c)) throw new BookingError("CLOSED");
      // Customers can only start on the times the venue offers. Staff at the counter may book any 15 minute mark.
      if (input.source !== "counter" && !onSlotGrid(outlet, date, startMin)) throw new BookingError("INVALID");

      const need = gridSlots(startMin, endMin);
      const byCustomer = input.source !== "counter";
      // The counter QR is for someone standing at the counter, so it only books today.
      if (input.source === "counter_qr" && date !== now.date) throw new BookingError("INVALID");
      let candidates = await resourcesFor(db, outlet.id, service, byCustomer);
      if (input.resourceId) candidates = candidates.filter((r) => r.id === input.resourceId);
      if (candidates.length === 0) throw new BookingError("NOT_FOUND");
      if (byCustomer) {
        const windows = await walkinWindows(db, outlet.id);
        candidates = candidates.filter((r) => !walkinOnly(windows, r.id, date, startMin, endMin));
        if (candidates.length === 0) throw new BookingError("SLOT_TAKEN");
      }
      const taken = await db.query<{ resource_id: string }>(
        "SELECT DISTINCT resource_id FROM booking_slots WHERE date = $1 AND resource_id = ANY($2) AND slot_min = ANY($3)",
        [date, candidates.map((r) => r.id), need]
      );
      const busy = new Set(taken.map((t) => t.resource_id));
      const resource = candidates.find((r) => !busy.has(r.id));
      if (!resource) throw new BookingError("SLOT_TAKEN");

      const rules = hasFeature(business, "peak_pricing")
        ? await db.query<any>("SELECT * FROM price_rules WHERE outlet_id = $1 AND active ORDER BY start_min", [outlet.id])
        : [];
      // A group size applies when the price is per person, or when the service lets a few people share one slot.
      const grouped = service.per_person || service.max_pax > 1;
      const pax = grouped ? Math.min(service.max_pax, Math.max(service.min_pax, Math.floor(Number(input.pax) || service.min_pax))) : 1;
      let price = priceAt(service, rules, date, startMin).cents * (service.per_person ? pax : 1);
      const addons = input.addonIds?.length
        ? await db.query<any>("SELECT id, name, price_cents FROM addons WHERE outlet_id = $1 AND active AND id = ANY($2)", [outlet.id, input.addonIds])
        : [];
      price += addons.reduce((s, a) => s + a.price_cents, 0);
      const extra = input.extra && input.extra.cents > 0 ? { name: input.extra.name.slice(0, 120), price_cents: Math.floor(input.extra.cents) } : null;
      if (extra) {
        price += extra.price_cents;
        addons.push(extra);
      }
      if (input.priceCentsOverride != null && input.source === "counter") price = Math.max(0, input.priceCentsOverride);

      if (business.plan === "launch" && input.source !== "counter" && !outlet.gateway_active) throw new BookingError("INVALID");

      let promoCode = "";
      let discount = 0;
      if (input.source !== "counter" && (input.promoCode ?? "").trim()) {
        const check = await validatePromo(db, outlet.id, input.promoCode!, price, date);
        if (!check.ok) throw new BookingError("PROMO");
        if (!(await redeemPromo(db, check.promo.id))) throw new BookingError("PROMO");
        promoCode = check.promo.code;
        discount = check.discountCents;
        price -= discount;
      }
      const deposit = input.source === "counter" ? 0 : depositFor(outlet, price, business);
      const needsPayment = deposit > 0;
      const customer = await upsertCustomer(db, business.id, input.customer, input.source === "counter");

      let booking: any = null;
      for (let attempt = 0; attempt < 5 && !booking; attempt++) {
        const code = randomCode("BK", 6);
        const exists = await db.query("SELECT 1 FROM bookings WHERE code = $1", [code]);
        if (exists.length) continue;
        booking = (
          await db.query<any>(
            `INSERT INTO bookings (code, business_id, outlet_id, resource_id, service_id, customer_id, member_id, service_name,
               date, start_min, end_min, status, source, price_cents, deposit_cents, addons, notes, hold_expires_at,
               promo_code, discount_cents)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING *`,
            [
              code,
              business.id,
              outlet.id,
              resource.id,
              service.id,
              customer.id,
              input.memberId ?? null,
              service.per_person || pax > 1 ? `${service.name}, ${pax} pax` : service.name,
              date,
              startMin,
              endMin,
              needsPayment ? "pending" : "confirmed",
              input.source,
              price,
              deposit,
              JSON.stringify(addons.map((a) => ({ name: a.name, cents: a.price_cents }))),
              (input.notes ?? "").slice(0, 500),
              needsPayment ? new Date(Date.now() + HOLD_MINUTES * 60_000) : null,
              promoCode,
              discount,
            ]
          )
        )[0];
      }
      if (!booking) throw new BookingError("INVALID");
      if (pax !== 1) booking = (await db.query<any>("UPDATE bookings SET pax = $2 WHERE id = $1 RETURNING *", [booking.id, pax]))[0];
      for (const m of need) {
        await db.query("INSERT INTO booking_slots (resource_id, date, slot_min, booking_id) VALUES ($1, $2, $3, $4)", [resource.id, date, m, booking.id]);
      }
      return { booking, customer, resource, service };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new BookingError("SLOT_TAKEN");
    throw err;
  }
}

export async function getBookingByCode(code: string) {
  return q1<any>(
    `SELECT b.*, o.name AS outlet_name, o.slug AS outlet_slug, o.address AS outlet_address, o.phone AS outlet_phone,
            o.cancel_hours, o.lat, o.lng, r.name AS resource_name,
            c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
     FROM bookings b JOIN outlets o ON o.id = b.outlet_id JOIN resources r ON r.id = b.resource_id
     LEFT JOIN customers c ON c.id = b.customer_id WHERE b.code = $1`,
    [String(code ?? "").toUpperCase()]
  );
}

/** Whether the customer may still cancel free of charge. */
export function canCustomerCancel(b: any) {
  // A session of a group event is changed or cancelled by the venue, with the rest of the event.
  if (b.event_id) return false;
  if (!["pending", "confirmed"].includes(b.status)) return false;
  return instantOf(b.date, b.start_min).getTime() - Date.now() >= (b.cancel_hours ?? 12) * 3600_000;
}

export async function cancelBooking(bookingId: string, opts: { status?: "cancelled" | "no_show" } = {}) {
  return tx(async (db) => {
    const b = (
      await db.query<any>(
        `UPDATE bookings SET status = $2, cancelled_at = now()
         WHERE id = $1 AND status IN ('pending','confirmed','checked_in') RETURNING *`,
        [bookingId, opts.status ?? "cancelled"]
      )
    )[0];
    if (!b) return null;
    await db.query("DELETE FROM booking_slots WHERE booking_id = $1", [b.id]);
    return b;
  });
}

/**
 * Move a booking to another time, and optionally another court, in one transaction.
 * If the new time is taken the booking stays exactly where it was.
 */
/** True when a start time is one the venue offers: a whole number of slot lengths after it opens. */
export function onSlotGrid(outlet: any, date: string, startMin: number) {
  const step = Math.max(GRID, outlet.slot_minutes as number);
  return intervalsFor(outlet, date).some(([o, c]) => startMin >= o && startMin < c && (startMin - o) % step === 0);
}

export async function rescheduleBooking(input: { bookingId: string; outlet: any; date: string; startMin: number; resourceId?: string | null; allowPast?: boolean; maxMoves?: number; byCustomer?: boolean }) {
  const { outlet, date, startMin } = input;
  if (!Number.isInteger(startMin) || startMin % GRID !== 0) throw new BookingError("INVALID");
  const now = myNow();
  if (date < now.date || (!input.allowPast && date === now.date && startMin <= now.minutes)) throw new BookingError("PAST");
  if (date > addDays(now.date, MAX_ADVANCE_DAYS)) throw new BookingError("INVALID");
  try {
    return await tx(async (db) => {
      await releaseExpiredHolds(db);
      const b = (await db.query<any>("SELECT * FROM bookings WHERE id = $1 AND outlet_id = $2 AND status IN ('pending','confirmed') FOR UPDATE", [input.bookingId, outlet.id]))[0];
      if (!b) throw new BookingError("NOT_FOUND");
      // Checked under the row lock, so two requests at once cannot both get through.
      if (input.maxMoves != null && b.moved_count >= input.maxMoves) throw new BookingError("TOO_LATE");
      if (input.byCustomer && b.event_id) throw new BookingError("TOO_LATE");
      const duration = b.end_min - b.start_min;
      const endMin = startMin + duration;
      if (!intervalsFor(outlet, date).some(([o, c]) => startMin >= o && endMin <= c)) throw new BookingError("CLOSED");
      const service = b.service_id ? (await db.query<any>("SELECT * FROM services WHERE id = $1", [b.service_id]))[0] : null;
      if (input.byCustomer) {
        if (!onSlotGrid(outlet, date, startMin)) throw new BookingError("INVALID");
        // A customer keeps the price they paid, so they may only move between times that cost the same.
        const business = (await db.query<any>("SELECT * FROM businesses WHERE id = $1", [b.business_id]))[0];
        if (service && business) {
          const rules = hasFeature(business, "peak_pricing") ? await db.query<any>("SELECT * FROM price_rules WHERE outlet_id = $1 AND active ORDER BY start_min", [outlet.id]) : [];
          if (priceAt(service, rules, date, startMin).cents !== priceAt(service, rules, b.date, b.start_min).cents) throw new BookingError("PROMO");
        }
      }
      let candidates = await resourcesFor(db, outlet.id, service, Boolean(input.byCustomer));
      if (input.byCustomer) {
        const windows = await walkinWindows(db, outlet.id);
        candidates = candidates.filter((r) => !walkinOnly(windows, r.id, date, startMin, endMin));
      }
      if (input.resourceId) candidates = candidates.filter((r) => r.id === input.resourceId);
      else candidates = [...candidates].sort((x, y) => Number(y.id === b.resource_id) - Number(x.id === b.resource_id)); // prefer the same court
      if (candidates.length === 0) throw new BookingError("NOT_FOUND");
      await db.query("DELETE FROM booking_slots WHERE booking_id = $1", [b.id]);
      const need = gridSlots(startMin, endMin);
      const taken = await db.query<{ resource_id: string }>("SELECT DISTINCT resource_id FROM booking_slots WHERE date = $1 AND resource_id = ANY($2) AND slot_min = ANY($3)", [date, candidates.map((r) => r.id), need]);
      const busy = new Set(taken.map((t) => t.resource_id));
      const resource = candidates.find((r) => !busy.has(r.id));
      if (!resource) throw new BookingError("SLOT_TAKEN");
      for (const m of need) await db.query("INSERT INTO booking_slots (resource_id, date, slot_min, booking_id) VALUES ($1,$2,$3,$4)", [resource.id, date, m, b.id]);
      const moved = (await db.query<any>("UPDATE bookings SET date = $2, start_min = $3, end_min = $4, resource_id = $5, reminder_sent_at = NULL, moved_count = moved_count + 1 WHERE id = $1 RETURNING *", [b.id, date, startMin, endMin, resource.id]))[0];
      return { booking: moved, from: { date: b.date, start_min: b.start_min, end_min: b.end_min, resource_id: b.resource_id } };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new BookingError("SLOT_TAKEN");
    throw err;
  }
}

export async function confirmBooking(db: Queryable, bookingId: string, paidCents: number) {
  const rows = await db.query<any>(
    `UPDATE bookings SET paid_cents = paid_cents + $2, hold_expires_at = NULL,
       status = CASE WHEN status IN ('pending','expired') THEN 'confirmed' ELSE status END
     WHERE id = $1 RETURNING *`,
    [bookingId, paidCents]
  );
  return rows[0] ?? null;
}

/** Scan a ticket at the door. Accepts the QR token or the short booking code. */
export async function checkIn(outletIds: string[], tokenOrCode: string) {
  let key = String(tokenOrCode ?? "").trim();
  // A ticket QR holds a link to the check-in screen, so a scanner may hand over the whole link.
  const linked = key.match(/[?&]code=([^&#\s]+)/);
  if (linked) key = decodeURIComponent(linked[1]);
  if (!key) return { ok: false as const, reason: "EMPTY" };
  const b = await q1<any>(
    `SELECT b.*, c.name AS customer_name, r.name AS resource_name FROM bookings b
     LEFT JOIN customers c ON c.id = b.customer_id JOIN resources r ON r.id = b.resource_id
     WHERE (b.qr_token = $1 OR b.code = $2) AND b.outlet_id = ANY($3)`,
    [key, key.toUpperCase(), outletIds]
  );
  if (!b) return { ok: false as const, reason: "NOT_FOUND" };
  if (b.status === "checked_in" || b.status === "completed") return { ok: false as const, reason: "ALREADY", booking: b };
  if (b.status !== "confirmed") return { ok: false as const, reason: b.status.toUpperCase(), booking: b };
  if (b.date !== myNow().date) return { ok: false as const, reason: "WRONG_DAY", booking: b };
  await q("UPDATE bookings SET status = 'checked_in', checked_in_at = now() WHERE id = $1", [b.id]);
  if (b.customer_id) await q("UPDATE customers SET last_visit_at = now() WHERE id = $1", [b.customer_id]);
  return { ok: true as const, booking: { ...b, status: "checked_in" } };
}

/** Block a resource for maintenance or a private event. Fails if anything is already booked there. */
export async function addClosure(outletId: string, c: { resourceId: string; date: string; startMin: number; endMin: number; reason: string }) {
  try {
    return await tx(async (db) => {
      const row = (
        await db.query<any>(
          "INSERT INTO closures (outlet_id, resource_id, date, start_min, end_min, reason) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
          [outletId, c.resourceId, c.date, c.startMin, c.endMin, c.reason.slice(0, 120)]
        )
      )[0];
      for (const m of gridSlots(c.startMin, c.endMin)) {
        await db.query("INSERT INTO booking_slots (resource_id, date, slot_min, closure_id) VALUES ($1,$2,$3,$4)", [c.resourceId, c.date, m, row.id]);
      }
      return row;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new BookingError("SLOT_TAKEN");
    throw err;
  }
}

export async function nextNumber(db: Queryable, key: string) {
  const rows = await db.query<{ value: number }>(
    "INSERT INTO counters (key, value) VALUES ($1, 1) ON CONFLICT (key) DO UPDATE SET value = counters.value + 1 RETURNING value",
    [key]
  );
  return rows[0].value;
}
