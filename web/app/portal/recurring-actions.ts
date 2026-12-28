"use server";

import { BookingError, cancelBooking, createBooking, MAX_ADVANCE_DAYS, WALKIN_NAME } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { emit } from "@/lib/events";
import { back, int, str } from "@/lib/form";
import { offerWaitlist, sendBookingConfirmation, sendCancellation } from "@/lib/messages";
import { emailInvoice, refundPayment } from "@/lib/payments";
import { createOrder, METHODS, PosError } from "@/lib/pos";
import { cancelSeriesBookings, createSeries, maxWeeksFrom, MAX_SERIES_WEEKS, MIN_SERIES_WEEKS } from "@/lib/recurring";
import { atLeast, audit, portalCtx } from "@/lib/session";
import { fmtDate, isDate, myNow, parseHhmm, toCents } from "@/lib/util";
import { revalidatePath } from "next/cache";

const HERE = "/portal/bookings/new";

const BOOKING_ERRORS: Record<string, string> = {
  SLOT_TAKEN: "That time is already taken. Pick another time or court.",
  CLOSED: "The outlet is closed at that time.",
  PAST: "That time has passed.",
  NOT_FOUND: "Choose a service and court from this outlet.",
  INVALID: "That date is not bookable.",
  TOO_LATE: "Too late to book that slot.",
};

const SKIP_REASONS: Record<string, string> = { SLOT_TAKEN: "already taken", CLOSED: "outlet closed" };

/** One counter booking, or a weekly series when `weeks` is 2 or more. Same checks as the single booking form. */
async function saveCounterBooking(fd: FormData, weeks: number) {
  const ctx = await portalCtx();
  const date = str(fd, "date", 10);
  const start = parseHhmm(str(fd, "time", 5));
  // A walk-in may give no name. They are saved as "Walk-in".
  const name = str(fd, "name", 80) || WALKIN_NAME;
  const pay = str(fd, "pay", 20);
  if (!isDate(date) || start == null) back(HERE, { err: "Enter a valid date and time." });
  if (pay !== "later" && !METHODS.includes(pay as any)) back(HERE, { err: "Choose how this booking is paid, or choose Pay later." });
  if (weeks > 1 && pay !== "later") back(HERE, { err: "A weekly series is saved unpaid. Choose Pay later, then take payment for each visit at the counter." });
  if (start % 15 !== 0) back(HERE, { err: "Times must be on a 15 minute mark, such as 10:00, 10:15 or 10:30." });
  if (weeks > 1) {
    if (!Number.isInteger(weeks) || weeks < MIN_SERIES_WEEKS || weeks > MAX_SERIES_WEEKS) back(HERE, { err: "Choose how many weeks to repeat." });
    if (date < myNow().date) back(HERE, { err: BOOKING_ERRORS.PAST });
    const fits = maxWeeksFrom(date);
    if (weeks > fits) {
      back(HERE, {
        err:
          fits >= MIN_SERIES_WEEKS
            ? `Bookings open ${MAX_ADVANCE_DAYS} days ahead, so from that date you can repeat for up to ${fits} weeks. Nothing was booked.`
            : `Bookings open ${MAX_ADVANCE_DAYS} days ahead, so that date is too far away to repeat. Nothing was booked.`,
      });
    }
  }
  const memberId = str(fd, "member", 60);
  const member = memberId ? await q1("SELECT id FROM members WHERE id = $1 AND business_id = $2", [memberId, ctx.business.id]) : null;
  const priceRaw = str(fd, "price", 12);
  const input = {
    outlet: ctx.outlet,
    business: ctx.business,
    serviceId: str(fd, "service", 60),
    date,
    startMin: start,
    resourceId: str(fd, "resource", 60) || null,
    memberId: (member as any)?.id ?? null,
    customer: { name, phone: str(fd, "phone", 30), email: str(fd, "email", 160) },
    notes: str(fd, "notes", 300),
    // Number of people, for a service priced per person. Left empty, the service minimum applies.
    pax: Number.parseInt(str(fd, "pax", 4), 10) || undefined,
    priceCentsOverride: priceRaw && atLeast(ctx, "manager") ? toCents(priceRaw) : null,
  };
  try {
    if (weeks <= 1) {
      const { booking } = await createBooking({ ...input, source: "counter" });
      let receipt = "";
      if (pay !== "later" && booking.price_cents > 0) {
        try {
          const sale = await createOrder({ business: ctx.business, outlet: ctx.outlet, lines: [{ kind: "booking", id: booking.id, qty: 1 }], method: pay, memberId: ctx.member?.id ?? null, customer: input.customer, byName: ctx.user.name });
          receipt = sale.invoice.id;
          if (sale.customer?.email) await emailInvoice(sale.invoice.id).catch(() => {});
          await audit(ctx, "pos.sale", `${sale.order.code} total ${sale.order.total_cents}`);
        } catch (e) {
          // The sale did not go through, so the slot goes back on the calendar.
          await cancelBooking(booking.id).catch(() => {});
          if (e instanceof PosError) back(HERE, { err: `${e.message} Nothing was booked.` });
          throw e;
        }
      }
      await sendBookingConfirmation(booking.id).catch(() => {});
      await emit(ctx.business.id, "booking.confirmed", { code: booking.code, date: booking.date, start_min: booking.start_min, paid_cents: 0 });
      await audit(ctx, "booking.created", `${booking.code} at the counter`);
      revalidatePath("/portal");
      if (receipt) back(`/portal/pos?receipt=${receipt}`, { ok: `Booking ${booking.code} is paid and the slot is off the calendar.` });
      back(`/portal/bookings?date=${date}`, { ok: `Booking ${booking.code} is confirmed. It is not paid yet.` });
    }
    const res = await createSeries({ ...input, weeks });
    const first = res.created[0];
    // One confirmation for the first visit. Later weeks get their usual reminder.
    await sendBookingConfirmation(first.id).catch(() => {});
    for (const b of res.created) {
      await emit(ctx.business.id, "booking.confirmed", { code: b.code, date: b.date, start_min: b.start_min, paid_cents: 0 }).catch(() => {});
    }
    await audit(ctx, "booking.series_created", `${res.created.length} weekly bookings from ${first.code}, ${res.skipped.length} skipped`);
    revalidatePath("/portal");
    const made = `${res.created.length} weekly ${res.created.length === 1 ? "booking is" : "bookings are"} confirmed, starting with ${first.code} on ${fmtDate(first.date)}.`;
    const missed = res.skipped.length
      ? ` Skipped ${res.skipped.length} ${res.skipped.length === 1 ? "week" : "weeks"}: ${res.skipped.map((s) => `${fmtDate(s.date)} (${SKIP_REASONS[s.reason] ?? "not available"})`).join(", ")}.`
      : "";
    back(`/portal/bookings?date=${date}`, { ok: made + missed });
  } catch (e) {
    if (e instanceof BookingError) {
      back(HERE, { err: weeks > 1 && (e.code === "SLOT_TAKEN" || e.code === "CLOSED") ? `${BOOKING_ERRORS[e.code]} The first week must be free, so nothing was booked.` : BOOKING_ERRORS[e.code] });
    }
    throw e;
  }
}

/** The new booking form posts here. "No repeat" makes one booking, anything else makes a weekly series. */
export async function saveBookingAction(fd: FormData) {
  const repeat = int(fd, "repeat", 0);
  await saveCounterBooking(fd, repeat > 1 ? repeat : 1);
}

/** Always makes a weekly series. Reads the number of weeks from `weeks`, or `repeat`. */
export async function newSeriesAction(fd: FormData) {
  const weeks = int(fd, "weeks", 0) || int(fd, "repeat", 0);
  if (weeks < MIN_SERIES_WEEKS || weeks > MAX_SERIES_WEEKS) back(HERE, { err: "Choose how many weeks to repeat." });
  await saveCounterBooking(fd, weeks);
}

/** Cancel what is left of a series. Managers and owners only. */
export async function cancelSeriesAction(fd: FormData) {
  const ctx = await portalCtx();
  const customer = await q1<any>("SELECT id FROM customers WHERE id = $1 AND business_id = $2", [str(fd, "customer", 60), ctx.business.id]);
  const here = customer ? `/portal/customers/${customer.id}` : "/portal/customers";
  if (!atLeast(ctx, "manager")) back(here, { err: "Only a manager or the owner can cancel a whole series." });
  const seriesId = str(fd, "series", 60);
  const fromRaw = str(fd, "from", 10);
  const from = isDate(fromRaw) ? fromRaw : myNow().date;
  const outletIds = ctx.outlets.map((o) => o.id);
  const cancelled = seriesId ? await cancelSeriesBookings(outletIds, seriesId, from) : [];
  if (!cancelled.length) back(here, { err: "There are no upcoming bookings left in that series." });
  for (const b of cancelled) {
    // Same follow up as cancelling one booking: return online money, tell the customer, offer the slot on.
    const pays = await q<any>("SELECT id FROM payments WHERE booking_id = $1 AND status = 'paid' AND online", [b.id]);
    for (const p of pays) await refundPayment(p.id).catch(() => {});
    await sendCancellation(b.id).catch(() => {});
    await offerWaitlist(b.outlet_id, b.date, b.start_min, b.end_min).catch(() => {});
    await emit(ctx.business.id, "booking.cancelled", { code: b.code, date: b.date, start_min: b.start_min }).catch(() => {});
  }
  await audit(ctx, "booking.series_cancelled", `${cancelled.length} bookings from ${fmtDate(cancelled[0].date)}, first ${cancelled[0].code}`);
  revalidatePath("/portal");
  back(here, { ok: `${cancelled.length} upcoming ${cancelled.length === 1 ? "booking was" : "bookings were"} cancelled and the slots are free again.` });
}
