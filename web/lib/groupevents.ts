import { BookingError, cancelBooking, createBooking, priceAt, upsertCustomer } from "@/lib/booking";
import { q, q1, tx } from "@/lib/db";
import { hasFeature } from "@/lib/plans";
import { balanceOf, createManualInvoice, INVOICE_COLS, InvoiceError, MAX_LINES, recordInvoicePayment, voidInvoice } from "@/lib/invoicing";
import { fmtDate, fmtTime, isDate, myNow, randomCode, rm } from "@/lib/util";

/**
 * Group events: a corporate outing, a birthday party or any booking of several sessions for one group.
 * An event starts as a plan with a quoted price. Its slots are taken, as ordinary bookings on the calendar, at the
 * moment the deposit is paid (or straight away when no deposit is asked). It has extra charges, a deposit rule and
 * one invoice, and all money for it goes through that invoice.
 */
export interface PlanSession {
  serviceId: string;
  serviceName: string;
  date: string;
  startMin: number;
  endMin: number;
  pax: number;
  units: number;
  /** Price of one court or room for this session, for everyone in it. */
  unitCents: number;
}

const planOf = (event: any) => ((event.plan as PlanSession[]) ?? []);
export const EVENT_KINDS = [
  { key: "corporate", label: "Corporate event" },
  { key: "team", label: "Team building" },
  { key: "birthday", label: "Birthday party" },
  { key: "school", label: "School or club" },
  { key: "private", label: "Private hire" },
] as const;

export const EVENT_ADVANCE_DAYS = 365;
export const MAX_SESSIONS = 24;
export const MAX_EXTRAS = 6;

export function kindLabel(key: string) {
  return EVENT_KINDS.find((k) => k.key === key)?.label ?? "Group event";
}

export class GroupEventError extends Error {}

const SESSION_ERRORS: Record<string, string> = {
  SLOT_TAKEN: "is already taken",
  CLOSED: "is outside opening hours",
  PAST: "has already passed",
  NOT_FOUND: "has a service that is not offered at this outlet",
  INVALID: `is not bookable (events can be booked up to ${EVENT_ADVANCE_DAYS} days ahead, on a 15 minute mark)`,
};

/** The deposit asked for an event: a share of the total, a fixed sum, or nothing. Never more than the total. */
export function depositOf(totalCents: number, type: string, value: number) {
  if (type === "percent") return Math.min(totalCents, Math.max(0, Math.round((totalCents * Math.min(100, Math.max(0, value))) / 100)));
  if (type === "fixed") return Math.min(totalCents, Math.max(0, Math.round(value)));
  return 0;
}

export interface EventMoney {
  sessionsCents: number;
  extrasCents: number;
  totalCents: number;
  depositCents: number;
  paidCents: number;
  creditedCents: number;
  balanceCents: number;
  /** Deposit still to collect. */
  depositDueCents: number;
  /** What to ask for next: the rest of the deposit, then the balance. */
  dueNowCents: number;
  state: "cancelled" | "unpaid" | "deposit_due" | "deposit_paid" | "part_paid" | "paid";
  /** True once the sessions are bookings on the calendar. */
  held: boolean;
}

const OWED = ["confirmed", "checked_in", "completed", "no_show"];

/** Every figure shown for an event. Once an invoice exists its total is the one that counts. */
export function eventMoney(event: any, sessions: any[], invoice: any | null): EventMoney {
  const held = sessions.length > 0;
  const sessionsCents = held ? sessions.filter((s) => OWED.includes(s.status)).reduce((t, s) => t + s.price_cents, 0) : planOf(event).reduce((t, s) => t + s.unitCents * s.units, 0);
  const extrasCents = ((event.extras as any[]) ?? []).reduce((t, x) => t + x.qty * x.cents, 0);
  const live = invoice && invoice.status !== "void" ? invoice : null;
  const totalCents = live ? live.total_cents : event.status === "cancelled" ? 0 : sessionsCents + extrasCents;
  const paidCents = live ? live.paid_cents : 0;
  const creditedCents = live ? live.credited_cents ?? 0 : 0;
  const balanceCents = live ? balanceOf(live) : totalCents;
  const depositCents = depositOf(totalCents, event.deposit_type, event.deposit_value);
  const depositDueCents = Math.min(balanceCents, Math.max(0, depositCents - paidCents));
  const dueNowCents = event.status === "cancelled" ? 0 : depositDueCents > 0 ? depositDueCents : balanceCents;
  const state: EventMoney["state"] =
    event.status === "cancelled" ? "cancelled" : balanceCents <= 0 && totalCents > 0 ? "paid" : depositDueCents > 0 ? "deposit_due" : paidCents > 0 ? (depositCents > 0 ? "deposit_paid" : "part_paid") : "unpaid";
  return { sessionsCents, extrasCents, totalCents, depositCents, paidCents, creditedCents, balanceCents, depositDueCents, dueNowCents, state, held };
}

export const MONEY_LABEL: Record<string, string> = { cancelled: "Cancelled", unpaid: "Unpaid", deposit_due: "Deposit due", deposit_paid: "Deposit paid", part_paid: "Part paid", paid: "Paid in full" };
export const MONEY_TONE: Record<string, string> = { cancelled: "zinc", unpaid: "blue", deposit_due: "amber", deposit_paid: "blue", part_paid: "blue", paid: "green" };

export async function loadEvent(eventId: string, businessId: string, outletIds?: string[]) {
  const event = await q1<any>(
    `SELECT e.*, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, o.name AS outlet_name
     FROM group_events e JOIN outlets o ON o.id = e.outlet_id LEFT JOIN customers c ON c.id = e.customer_id
     WHERE e.id = $1 AND e.business_id = $2`,
    [eventId, businessId]
  );
  if (!event || (outletIds && !outletIds.includes(event.outlet_id))) return null;
  const sessions = await q<any>("SELECT b.*, r.name AS resource_name FROM bookings b JOIN resources r ON r.id = b.resource_id WHERE b.event_id = $1 ORDER BY b.date, b.start_min, r.sort, r.name", [event.id]);
  const invoice = event.invoice_id ? await q1<any>(`SELECT ${INVOICE_COLS} FROM invoices i WHERE i.id = $1`, [event.invoice_id]) : null;
  return { event, sessions, invoice, money: eventMoney(event, sessions, invoice) };
}

export async function listEvents(businessId: string, outletIds: string[], limit = 100) {
  const events = await q<any>(
    `SELECT e.*, c.name AS customer_name,
            (SELECT MIN(b.date) FROM bookings b WHERE b.event_id = e.id) AS booked_first,
            (SELECT COUNT(*)::int FROM bookings b WHERE b.event_id = e.id) AS booked_count
     FROM group_events e LEFT JOIN customers c ON c.id = e.customer_id
     WHERE e.business_id = $1 AND e.outlet_id = ANY($2) ORDER BY e.created_at DESC LIMIT $3`,
    [businessId, outletIds, limit]
  );
  if (!events.length) return [];
  const ids = events.map((e) => e.id);
  const sessions = await q<any>("SELECT event_id, status, price_cents FROM bookings WHERE event_id = ANY($1)", [ids]);
  const invoices = await q<any>(`SELECT ${INVOICE_COLS} FROM invoices i WHERE i.id = ANY($1)`, [events.map((e) => e.invoice_id).filter(Boolean)]);
  return events.map((e) => {
    const plan = planOf(e);
    return {
      ...e,
      first_date: e.booked_first ?? plan.map((s) => s.date).sort()[0] ?? null,
      session_count: e.booked_count || plan.reduce((t, s) => t + s.units, 0),
      money: eventMoney(e, sessions.filter((s) => s.event_id === e.id), invoices.find((i) => i.id === e.invoice_id) ?? null),
    };
  });
}

export interface NewGroupEvent {
  business: any;
  outlet: any;
  kind: string;
  title: string;
  company?: string;
  contact: { name: string; phone?: string; email?: string };
  pax: number;
  notes?: string;
  /** `priceCents` is per person for a per-person service, otherwise for one court or room. */
  sessions: { serviceId: string; date: string; startMin: number; pax?: number; units?: number; priceCents?: number | null }[];
  extras?: { name: string; qty: number; cents: number }[];
  depositType: string;
  depositValue: number;
  byName?: string;
}

/**
 * Book every session of an event, or none of them. If one session cannot be booked the ones already made
 * are removed again, so a half-booked event never holds slots.
 */
export async function createGroupEvent(input: NewGroupEvent) {
  const { business, outlet } = input;
  const title = input.title.trim().slice(0, 120);
  const name = (input.contact.name ?? "").trim().slice(0, 120);
  if (!title) throw new GroupEventError("Give the event a name.");
  if (!name) throw new GroupEventError("Enter the contact person's name.");
  if (!(input.contact.phone ?? "").trim() && !(input.contact.email ?? "").trim()) throw new GroupEventError("Enter a mobile number or an email for the contact person.");
  const kind = EVENT_KINDS.some((k) => k.key === input.kind) ? input.kind : "corporate";
  const sessions = input.sessions.filter((s) => s.serviceId);
  if (!sessions.length) throw new GroupEventError("Add at least one session.");
  const services = await q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active", [outlet.id]);
  let count = 0;
  sessions.forEach((s, i) => {
    const n = i + 1;
    const svc = services.find((x) => x.id === s.serviceId);
    if (!svc) throw new GroupEventError(`Session ${n}: choose a service.`);
    if (!isDate(s.date) || !Number.isInteger(s.startMin)) throw new GroupEventError(`Session ${n}: enter a date and a start time.`);
    const units = s.units ?? 1;
    if (!Number.isInteger(units) || units < 1 || units > 20) throw new GroupEventError(`Session ${n}: the number of courts or rooms must be between 1 and 20.`);
    if (svc.per_person) {
      const pax = s.pax ?? svc.min_pax;
      if (!Number.isInteger(pax) || pax < svc.min_pax || pax > svc.max_pax) throw new GroupEventError(`Session ${n}: ${svc.name} takes ${svc.min_pax} to ${svc.max_pax} people in one session. Split a bigger group over more sessions.`);
    }
    if (s.priceCents != null && (!Number.isInteger(s.priceCents) || s.priceCents < 0)) throw new GroupEventError(`Session ${n}: enter a valid price.`);
    count += units;
  });
  if (count > MAX_SESSIONS) throw new GroupEventError(`An event can hold up to ${MAX_SESSIONS} sessions. Split a bigger one into two events.`);
  const extras = (input.extras ?? [])
    .map((x) => ({ name: String(x.name ?? "").trim().slice(0, 120), qty: Math.round(Number(x.qty) || 1), cents: Math.round(Number(x.cents) || 0) }))
    .filter((x) => x.name);
  if (extras.length > MAX_EXTRAS) throw new GroupEventError(`Add up to ${MAX_EXTRAS} extra charges.`);
  for (const x of extras) if (x.qty < 1 || x.qty > 999 || x.cents <= 0) throw new GroupEventError(`Enter a quantity and a price for "${x.name}".`);
  if (count + extras.length > MAX_LINES) throw new GroupEventError("That is too many lines for one invoice. Split the event in two.");
  const depositType = ["percent", "fixed"].includes(input.depositType) ? input.depositType : "none";
  const depositValue = Math.round(Number(input.depositValue) || 0);
  if (depositType === "percent" && (depositValue < 1 || depositValue > 100)) throw new GroupEventError("The deposit must be between 1% and 100%.");
  if (depositType === "fixed" && depositValue <= 0) throw new GroupEventError("Enter the deposit amount.");

  // Quote every session now, so the total and the deposit are known before any slot is taken.
  const rules = hasFeature(business, "peak_pricing") ? await q<any>("SELECT * FROM price_rules WHERE outlet_id = $1 AND active ORDER BY start_min", [outlet.id]) : [];
  const plan: PlanSession[] = sessions.map((s) => {
    const svc = services.find((x) => x.id === s.serviceId);
    const pax = svc.per_person ? (s.pax ?? svc.min_pax) : 1;
    const each = s.priceCents != null ? s.priceCents : priceAt(svc, rules, s.date, s.startMin).cents;
    return { serviceId: svc.id, serviceName: svc.per_person ? `${svc.name}, ${pax} pax` : svc.name, date: s.date, startMin: s.startMin, endMin: s.startMin + svc.duration_min, pax, units: s.units ?? 1, unitCents: each * pax };
  });
  const total = plan.reduce((t, s) => t + s.unitCents * s.units, 0) + extras.reduce((t, x) => t + x.qty * x.cents, 0);
  if (total <= 0) throw new GroupEventError("The event total is RM0. Add a price to at least one session or extra charge.");
  if (depositType === "fixed" && depositValue > total) throw new GroupEventError(`The deposit is more than the event total of ${rm(total)}. Nothing was saved.`);

  const customer = await tx((db) => upsertCustomer(db, business.id, { name, phone: input.contact.phone, email: input.contact.email }, true));
  let event: any = null;
  for (let i = 0; i < 5 && !event; i++) {
    event = await q1<any>(
      `INSERT INTO group_events (code, business_id, outlet_id, customer_id, kind, title, company, pax, notes, extras, deposit_type, deposit_value, by_name, plan, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pending') ON CONFLICT (code) DO NOTHING RETURNING *`,
      [randomCode("EV", 6), business.id, outlet.id, customer.id, kind, title, (input.company ?? "").trim().slice(0, 120), Math.min(100000, Math.max(1, Math.round(input.pax) || 1)), (input.notes ?? "").trim().slice(0, 1000), JSON.stringify(extras), depositType, depositType === "none" ? 0 : depositValue, input.byName ?? "", JSON.stringify(plan)]
    );
  }
  if (!event) throw new GroupEventError("The event could not be saved. Try again.");
  try {
    // Take the slots to prove every session fits. They stay taken only when no deposit is asked.
    await holdSessions(event, business, outlet);
    if (depositType !== "none") await releaseSessions(event.id);
  } catch (e) {
    await q("DELETE FROM group_events WHERE id = $1", [event.id]);
    throw e;
  }
  return (await loadEvent(event.id, business.id))!;
}

/** Turn the plan into bookings on the calendar: every session, or none of them. */
async function holdSessions(event: any, business: any, outlet: any) {
  const contact = (await q1<any>("SELECT name, phone, email FROM customers WHERE id = $1", [event.customer_id])) ?? { name: event.title };
  const plan = planOf(event);
  const made: string[] = [];
  try {
    for (let i = 0; i < plan.length; i++) {
      const s = plan[i];
      for (let u = 0; u < s.units; u++) {
        try {
          const { booking } = await createBooking({
            outlet,
            business,
            serviceId: s.serviceId,
            date: s.date,
            startMin: s.startMin,
            customer: { name: contact.name, phone: contact.phone ?? undefined, email: contact.email ?? undefined },
            source: "counter",
            pax: s.pax,
            priceCentsOverride: s.unitCents,
            notes: `${kindLabel(event.kind)} ${event.code}: ${event.title}`,
            maxAdvanceDays: EVENT_ADVANCE_DAYS,
          });
          made.push(booking.id);
        } catch (e) {
          if (e instanceof BookingError) {
            const free = s.units > 1 && e.code === "SLOT_TAKEN" ? ` Only ${u} of the ${s.units} courts or rooms are free then.` : "";
            throw new GroupEventError(`Session ${i + 1} on ${fmtDate(s.date)} at ${fmtTime(s.startMin)} ${SESSION_ERRORS[e.code] ?? "could not be booked"}.${free} No slot was taken.`);
          }
          throw e;
        }
      }
    }
    await q("UPDATE bookings SET event_id = $2 WHERE id = ANY($1)", [made, event.id]);
    await q("UPDATE group_events SET status = 'confirmed' WHERE id = $1", [event.id]);
  } catch (e) {
    if (made.length) {
      await q("DELETE FROM booking_slots WHERE booking_id = ANY($1)", [made]);
      await q("DELETE FROM bookings WHERE id = ANY($1)", [made]);
    }
    throw e;
  }
}

/** Give the slots back and return the event to a plan. Only used before any money is recorded against the hold. */
async function releaseSessions(eventId: string) {
  await q("DELETE FROM booking_slots WHERE booking_id IN (SELECT id FROM bookings WHERE event_id = $1)", [eventId]);
  await q("DELETE FROM bookings WHERE event_id = $1", [eventId]);
  await q("UPDATE group_events SET status = 'pending' WHERE id = $1", [eventId]);
}

/** Raise the one invoice for an event. Calling it again returns the invoice that already exists. */
export async function issueEventInvoice(eventId: string, businessId: string) {
  const loaded = await loadEvent(eventId, businessId);
  if (!loaded) throw new GroupEventError("Event not found.");
  const { event, sessions, money } = loaded;
  if (event.status === "cancelled") throw new GroupEventError("This event is cancelled.");
  if (loaded.invoice && loaded.invoice.status !== "void") return loaded.invoice;
  const live = sessions.filter((s) => OWED.includes(s.status));
  const plan = planOf(event);
  if (!live.length && !plan.length) throw new GroupEventError("This event has no sessions to invoice.");
  const firstDate = live.length ? live[0].date : plan.map((s) => s.date).sort()[0];
  const lines = [
    ...(live.length
      ? live.map((s) => ({ name: `${s.service_name}, ${fmtDate(s.date)} ${fmtTime(s.start_min)}, ${s.resource_name}`.slice(0, 200), qty: 1, cents: s.price_cents }))
      : plan.map((s) => ({ name: `${s.serviceName}, ${fmtDate(s.date)} ${fmtTime(s.startMin)}`.slice(0, 200), qty: s.units, cents: s.unitCents }))),
    ...((event.extras as any[]) ?? []).map((x) => ({ name: x.name, qty: x.qty, cents: x.cents })),
  ];
  const today = myNow().date;
  const first = firstDate > today ? firstDate : today;
  const terms =
    money.depositCents > 0 && money.depositCents < money.totalCents
      ? `A deposit of ${rm(money.depositCents)} is due now. Your slots are reserved when the deposit is paid. The balance of ${rm(money.totalCents - money.depositCents)} is due by ${fmtDate(first)}.`
      : `Payment in full is due by ${fmtDate(first)}.`;
  let invoice: any;
  try {
    invoice = await createManualInvoice({
      businessId,
      outletId: event.outlet_id,
      customerId: event.customer_id,
      customer: event.customer_id ? undefined : { name: event.title },
      lines,
      dueDate: first,
      notes: `${kindLabel(event.kind)} ${event.code}: ${event.title}${event.company ? ` (${event.company})` : ""}, ${event.pax} people. ${terms}`,
    });
  } catch (e) {
    if (e instanceof InvoiceError) throw new GroupEventError(e.message);
    throw e;
  }
  const won = await q1("UPDATE group_events SET invoice_id = $2 WHERE id = $1 AND (invoice_id IS NULL OR invoice_id IN (SELECT id FROM invoices WHERE status = 'void')) RETURNING id", [event.id, invoice.id]);
  if (!won) {
    // Two people pressed the button at once: keep the first invoice and cancel this one.
    await voidInvoice(invoice.id, businessId).catch(() => {});
    return (await loadEvent(eventId, businessId))!.invoice;
  }
  return invoice;
}

/**
 * Take money for an event: the deposit first, then the balance, or any amount in between. It is recorded on the
 * event's invoice, which is raised first if it does not exist yet. The slots are taken when the deposit is covered.
 */
export async function payGroupEvent(eventId: string, businessId: string, pay: { amountCents?: number; method: string; expectDueCents?: number }) {
  const before = await loadEvent(eventId, businessId);
  if (!before) throw new GroupEventError("Event not found.");
  if (before.event.status === "cancelled") throw new GroupEventError("This event is cancelled.");
  if (before.money.balanceCents <= 0) throw new GroupEventError("This event is already paid in full.");
  // A second press of the same button must not go on to take the next amount.
  if (pay.expectDueCents != null && pay.expectDueCents !== before.money.dueNowCents) throw new GroupEventError("The amount due has changed. Check the figures and try again.");
  const amount = pay.amountCents ?? before.money.dueNowCents;
  if (!Number.isInteger(amount) || amount <= 0) throw new GroupEventError("Enter an amount more than zero.");
  if (amount > before.money.balanceCents) throw new GroupEventError(`The balance due is ${rm(before.money.balanceCents)}. Enter that amount or less.`);
  const invoice = await issueEventInvoice(eventId, businessId);
  // The payment that completes the deposit takes the slots. If a slot has gone meanwhile, no money is recorded.
  const holdNow = before.event.status === "pending" && before.money.paidCents + amount >= before.money.depositCents;
  if (holdNow) {
    const business = await q1<any>("SELECT * FROM businesses WHERE id = $1", [businessId]);
    const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [before.event.outlet_id]);
    await holdSessions(before.event, business, outlet);
  }
  try {
    await recordInvoicePayment(invoice.id, businessId, { amountCents: amount, method: pay.method });
  } catch (e) {
    if (holdNow) await releaseSessions(eventId);
    if (e instanceof InvoiceError) throw new GroupEventError(e.message);
    throw e;
  }
  return { ...(await loadEvent(eventId, businessId))!, paidNowCents: amount, heldNow: holdNow };
}

/**
 * Cancel an event: every session is cancelled and its slot freed. An invoice with nothing paid is voided.
 * Money already received stays on the invoice for the manager to refund or credit.
 */
export async function cancelGroupEvent(eventId: string, businessId: string) {
  const loaded = await loadEvent(eventId, businessId);
  if (!loaded) throw new GroupEventError("Event not found.");
  if (loaded.event.status === "cancelled") throw new GroupEventError("This event is already cancelled.");
  let freed = 0;
  for (const s of loaded.sessions) if (await cancelBooking(s.id)) freed++;
  await q("UPDATE group_events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [eventId]);
  let invoiceState: "none" | "voided" | "kept" = "none";
  const inv = loaded.invoice;
  if (inv && inv.status !== "void") {
    if (inv.paid_cents <= 0 && (inv.credited_cents ?? 0) <= 0) {
      await voidInvoice(inv.id, businessId);
      invoiceState = "voided";
    } else invoiceState = "kept";
  }
  return { event: loaded.event, sessions: loaded.sessions, freed, invoiceState, paidCents: inv?.paid_cents ?? 0 };
}
