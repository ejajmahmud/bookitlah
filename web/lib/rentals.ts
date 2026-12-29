// Rentals: an item (a dress, a costume) goes out on a collection date and comes back on a return date.
// A rental holds the item for every day in between, plus a turnaround day for cleaning, so it cannot go out twice.
import { BookingError, cancelBooking, createBooking, type NewBooking } from "@/lib/booking";
import { q, q1, tx, type Queryable } from "@/lib/db";
import { addDays, fmtDate, isDate, myNow } from "@/lib/util";

/** Days an item is kept back after it returns, for cleaning and checks. */
export const TURNAROUND_DAYS = 1;
export const MAX_RENTAL_DAYS = 30;

export type RentalCode = "ITEM" | "ITEM_BUSY" | "DATES" | "NOT_COLLECTION";

export class RentalError extends Error {
  constructor(public code: RentalCode) {
    super(code);
  }
}

// A reserved rental whose collection appointment was cancelled, or whose payment hold ran out, no longer holds the item.
const HOLDS = `r.status IN ('reserved','collected')
  AND NOT (r.status = 'reserved' AND r.booking_id IS NOT NULL AND EXISTS (SELECT 1 FROM bookings b WHERE b.id = r.booking_id AND b.status IN ('cancelled','expired','no_show')))`;

/** The date an item is free again after a rental ending on `returnDate`. */
export function freeAgain(returnDate: string) {
  return addDays(returnDate, TURNAROUND_DAYS + 1);
}

export function returnDateFor(item: { days: number }, collectDate: string) {
  return addDays(collectDate, Math.max(1, item.days));
}

/** Every active item of an outlet, each marked free or not for a collection on `collectDate`. */
export async function itemsFor(outletId: string, collectDate: string, db: Queryable = { query: q }) {
  const items = await db.query<any>("SELECT * FROM rental_items WHERE outlet_id = $1 AND active ORDER BY category, name", [outletId]);
  if (!items.length) return [];
  const busy = await db.query<{ item_id: string; collect_date: string; return_date: string }>(
    `SELECT r.item_id, r.collect_date, r.return_date FROM rentals r WHERE r.outlet_id = $1 AND ${HOLDS}`,
    [outletId]
  );
  return items.map((it) => {
    const ret = returnDateFor(it, collectDate);
    const clash = busy.find((r) => r.item_id === it.id && r.collect_date <= addDays(ret, TURNAROUND_DAYS) && addDays(r.return_date, TURNAROUND_DAYS) >= collectDate);
    return { ...it, return_date: ret, free: !clash, free_from: clash ? freeAgain(clash.return_date) : null };
  });
}

export interface NewRental {
  outlet: any;
  business: any;
  itemId: string;
  serviceId: string;
  date: string;
  startMin: number;
  /** Staff may set the return date. Customers get the item's standard number of days. */
  returnDate?: string;
  customer: NewBooking["customer"];
  source: "online" | "counter";
  notes?: string;
}

/**
 * Reserve an item and book its collection appointment together.
 * The item row is locked while its dates are checked, so two people cannot take the same dress for the same days.
 */
export async function createRental(input: NewRental) {
  const { outlet, date } = input;
  const service = await q1<any>("SELECT * FROM services WHERE id = $1 AND outlet_id = $2 AND active", [input.serviceId, outlet.id]);
  if (!service || service.kind !== "collection") throw new RentalError("NOT_COLLECTION");
  if (!isDate(date)) throw new RentalError("DATES");

  const rental = await tx(async (db) => {
    const item = (await db.query<any>("SELECT * FROM rental_items WHERE id = $1 AND outlet_id = $2 AND active FOR UPDATE", [input.itemId, outlet.id]))[0];
    if (!item) throw new RentalError("ITEM");
    const ret = input.source === "counter" && isDate(input.returnDate) ? input.returnDate : returnDateFor(item, date);
    if (ret <= date || ret > addDays(date, MAX_RENTAL_DAYS)) throw new RentalError("DATES");
    const clash = await db.query(
      `SELECT 1 FROM rentals r WHERE r.item_id = $1 AND ${HOLDS} AND r.collect_date <= $2 AND r.return_date >= $3 LIMIT 1`,
      [item.id, addDays(ret, TURNAROUND_DAYS), addDays(date, -TURNAROUND_DAYS)]
    );
    if (clash.length) throw new RentalError("ITEM_BUSY");
    const row = (
      await db.query<any>(
        `INSERT INTO rentals (outlet_id, item_id, collect_date, return_date, fee_cents, deposit_cents, deposit_status, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [outlet.id, item.id, date, ret, item.fee_cents, item.deposit_cents, item.deposit_cents > 0 ? "due" : "none", (input.notes ?? "").slice(0, 300)]
      )
    )[0];
    return { row, item };
  });

  const label = [rental.item.name, rental.item.size ? `size ${rental.item.size}` : "", rental.item.code ? `#${rental.item.code}` : ""].filter(Boolean).join(", ");
  try {
    const made = await createBooking({
      outlet: input.outlet,
      business: input.business,
      serviceId: service.id,
      date,
      startMin: input.startMin,
      customer: input.customer,
      source: input.source,
      notes: `${label}. Return by ${fmtDate(rental.row.return_date)}.${input.notes ? ` ${input.notes}` : ""}`,
      extra: { name: `Rental: ${label}`, cents: rental.item.fee_cents },
      maxAdvanceDays: input.source === "counter" ? 365 : undefined,
    });
    const row = (await q1<any>("UPDATE rentals SET booking_id = $2, customer_id = $3 WHERE id = $1 RETURNING *", [rental.row.id, made.booking.id, made.customer.id]))!;
    return { rental: row, item: rental.item, booking: made.booking, customer: made.customer };
  } catch (err) {
    // No appointment, no rental: give the item back.
    await q("DELETE FROM rentals WHERE id = $1", [rental.row.id]);
    throw err;
  }
}

/** Reserved rentals whose appointment was cancelled are closed, so the board shows the truth. */
export async function syncRentals(outletId: string) {
  await q(
    `UPDATE rentals r SET status = 'cancelled' WHERE r.outlet_id = $1 AND r.status = 'reserved' AND r.booking_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM bookings b WHERE b.id = r.booking_id AND b.status IN ('cancelled','expired','no_show'))`,
    [outletId]
  );
}

export async function rentalBoard(outletId: string) {
  await syncRentals(outletId);
  const today = myNow().date;
  const rows = await q<any>(
    `SELECT r.*, i.name AS item_name, i.code AS item_code, i.size AS item_size, i.colour AS item_colour, c.name AS customer_name, c.phone AS customer_phone,
            b.code AS booking_code, b.start_min, b.status AS booking_status, b.price_cents, b.paid_cents
     FROM rentals r JOIN rental_items i ON i.id = r.item_id LEFT JOIN customers c ON c.id = r.customer_id LEFT JOIN bookings b ON b.id = r.booking_id
     WHERE r.outlet_id = $1 AND (r.status IN ('reserved','collected') OR r.created_at > now() - interval '30 days')
     ORDER BY r.collect_date, b.start_min NULLS LAST`,
    [outletId]
  );
  return {
    today,
    collecting: rows.filter((r) => r.status === "reserved" && r.collect_date <= today),
    upcoming: rows.filter((r) => r.status === "reserved" && r.collect_date > today),
    out: rows.filter((r) => r.status === "collected").sort((a, b) => a.return_date.localeCompare(b.return_date)),
    closed: rows.filter((r) => r.status === "returned" || r.status === "cancelled").sort((a, b) => String(b.returned_at ?? b.created_at).localeCompare(String(a.returned_at ?? a.created_at))).slice(0, 15),
  };
}

/** Hand the item over. The collection appointment is checked in at the same moment. */
export async function collectRental(id: string, outletId: string) {
  const r = await q1<any>(
    "UPDATE rentals SET status = 'collected', collected_at = now(), deposit_status = CASE WHEN deposit_cents > 0 THEN 'held' ELSE 'none' END WHERE id = $1 AND outlet_id = $2 AND status = 'reserved' RETURNING *",
    [id, outletId]
  );
  if (r?.booking_id) await q("UPDATE bookings SET status = 'checked_in' WHERE id = $1 AND status = 'confirmed'", [r.booking_id]);
  return r;
}

/** Take the item back. The deposit is recorded as returned, or kept when there is damage or a late return. */
export async function returnRental(id: string, outletId: string, keepDeposit: boolean, note = "") {
  const r = await q1<any>(
    `UPDATE rentals SET status = 'returned', returned_at = now(),
       deposit_status = CASE WHEN deposit_cents = 0 THEN 'none' WHEN $3 THEN 'kept' ELSE 'returned' END,
       notes = CASE WHEN $4 <> '' THEN trim(notes || ' ' || $4) ELSE notes END
     WHERE id = $1 AND outlet_id = $2 AND status = 'collected' RETURNING *`,
    [id, outletId, keepDeposit, note.slice(0, 200)]
  );
  if (r?.booking_id) await q("UPDATE bookings SET status = 'completed' WHERE id = $1 AND status = 'checked_in'", [r.booking_id]);
  return r;
}

/** Cancel a rental that has not gone out yet, and free its collection appointment. */
export async function cancelRental(id: string, outletId: string) {
  const r = await q1<any>("UPDATE rentals SET status = 'cancelled' WHERE id = $1 AND outlet_id = $2 AND status = 'reserved' RETURNING *", [id, outletId]);
  if (r?.booking_id) await cancelBooking(r.booking_id).catch(() => {});
  return r;
}

/** The rental behind a collection appointment, for the customer's ticket. */
export async function rentalForBooking(bookingId: string) {
  return q1<any>(
    "SELECT r.*, i.name AS item_name, i.size AS item_size, i.colour AS item_colour, i.code AS item_code FROM rentals r JOIN rental_items i ON i.id = r.item_id WHERE r.booking_id = $1",
    [bookingId]
  );
}

export { BookingError };
