"use server";

import { addClosure, BookingError, cancelBooking, checkIn, createBooking, rescheduleBooking } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { emit } from "@/lib/events";
import { back, str } from "@/lib/form";
import { offerWaitlist, sendBookingConfirmation, sendCancellation, sendMoved } from "@/lib/messages";
import { refundPayment, creditCommission } from "@/lib/payments";
import { atLeast, audit, portalCtx } from "@/lib/session";
import { isDate, parseHhmm, toCents } from "@/lib/util";
import { revalidatePath } from "next/cache";

async function ownBooking(ctx: Awaited<ReturnType<typeof portalCtx>>, id: string) {
  return q1<any>("SELECT * FROM bookings WHERE id = $1 AND outlet_id = ANY($2)", [id, ctx.outlets.map((o) => o.id)]);
}

export async function newBookingAction(fd: FormData) {
  const ctx = await portalCtx();
  const here = "/portal/bookings/new";
  const date = str(fd, "date", 10);
  const start = parseHhmm(str(fd, "time", 5));
  const name = str(fd, "name", 80);
  if (!isDate(date) || start == null) back(here, { err: "Enter a valid date and time." });
  if (start % 15 !== 0) back(here, { err: "Times must be on a 15 minute mark, such as 10:00, 10:15 or 10:30." });
  if (name.length < 2) back(here, { err: "Enter the customer's name." });
  const memberId = str(fd, "member", 60);
  const member = memberId ? await q1("SELECT id FROM members WHERE id = $1 AND business_id = $2", [memberId, ctx.business.id]) : null;
  const priceRaw = str(fd, "price", 12);
  try {
    const { booking } = await createBooking({
      outlet: ctx.outlet,
      business: ctx.business,
      serviceId: str(fd, "service", 60),
      date,
      startMin: start,
      resourceId: str(fd, "resource", 60) || null,
      memberId: (member as any)?.id ?? null,
      customer: { name, phone: str(fd, "phone", 30), email: str(fd, "email", 160) },
      source: "counter",
      notes: str(fd, "notes", 300),
      pax: Number(str(fd, "pax", 4)) || undefined,
      priceCentsOverride: priceRaw && atLeast(ctx, "manager") ? toCents(priceRaw) : null,
    });
    await sendBookingConfirmation(booking.id).catch(() => {});
    await emit(ctx.business.id, "booking.confirmed", { code: booking.code, date: booking.date, start_min: booking.start_min, paid_cents: 0 });
    await audit(ctx, "booking.created", `${booking.code} at the counter`);
    revalidatePath("/portal");
    back(`/portal/bookings?date=${date}`, { ok: `Booking ${booking.code} is confirmed.` });
  } catch (e) {
    if (e instanceof BookingError) {
      const msg: Record<string, string> = { SLOT_TAKEN: "That time is already taken. Pick another time or court.", CLOSED: "The outlet is closed at that time.", PAST: "That time has passed.", NOT_FOUND: "Choose a service and court from this outlet.", INVALID: "That date is not bookable.", TOO_LATE: "Too late to book that slot." };
      back(here, { err: msg[e.code] });
    }
    throw e;
  }
}

export async function bookingStatusAction(fd: FormData) {
  const ctx = await portalCtx();
  const b = await ownBooking(ctx, str(fd, "id", 60));
  const to = str(fd, "to");
  const here = str(fd, "back", 200) || "/portal/bookings";
  if (!b) back(here, { err: "Booking not found." });
  if (to === "checked_in") {
    const res = await checkIn(ctx.outlets.map((o) => o.id), b.code);
    back(here, res.ok ? { ok: `${b.code} checked in.` } : { err: res.reason === "WRONG_DAY" ? "That booking is for a different day." : `Cannot check in: booking is ${b.status.replace("_", " ")}.` });
  }
  if (to === "completed") {
    await q("UPDATE bookings SET status = 'completed' WHERE id = $1 AND status IN ('confirmed','checked_in')", [b.id]);
    if (b.customer_id) await q("UPDATE customers SET last_visit_at = now() WHERE id = $1", [b.customer_id]);
    back(here, { ok: `${b.code} marked as completed.` });
  }
  if (to === "cancelled" && b.event_id) back(here, { err: "This booking is a session of a group event. Cancel the event from Events, so its invoice and deposit are handled together." });
  if (to === "cancelled" || to === "no_show") {
    if (to === "cancelled" && !atLeast(ctx, "manager") && (await q1("SELECT 1 FROM payments WHERE booking_id = $1 AND status = 'paid' AND online", [b.id]))) {
      back(here, { err: "This booking was paid online, so cancelling it sends a refund. Ask a manager to cancel it." });
    }
    const done = await cancelBooking(b.id, { status: to });
    if (done) {
      if (to === "cancelled") {
        // A cancellation by the venue returns any online deposit.
        const pays = await q<any>("SELECT id FROM payments WHERE booking_id = $1 AND status = 'paid' AND online", [b.id]);
        for (const p of pays) await refundPayment(p.id).catch(() => {});
        await sendCancellation(b.id).catch(() => {});
      }
      await offerWaitlist(b.outlet_id, b.date, b.start_min, b.end_min).catch(() => {});
      await emit(ctx.business.id, `booking.${to}`, { code: b.code, date: b.date, start_min: b.start_min });
      await audit(ctx, `booking.${to}`, b.code);
    }
    back(here, { ok: to === "cancelled" ? `${b.code} cancelled. Any online deposit is being returned.` : `${b.code} marked as a no-show. The deposit is kept.` });
  }
  back(here);
}

export async function scanAction(fd: FormData) {
  const ctx = await portalCtx();
  const res = await checkIn(ctx.outlets.map((o) => o.id), str(fd, "code", 400));
  if (res.ok) {
    const b = res.booking;
    back("/portal/checkin", { ok: `Checked in: ${b.customer_name ?? "Guest"}, ${b.service_name}, ${b.resource_name}. Balance to collect: RM${((b.price_cents - b.paid_cents) / 100).toFixed(2)}.` });
  }
  const why: Record<string, string> = { EMPTY: "Scan or type a booking code.", NOT_FOUND: "No booking with that code at this outlet.", ALREADY: "That ticket was already checked in.", WRONG_DAY: `That booking is for ${res.booking?.date}, not today.`, PENDING: "That booking has not been paid yet.", CANCELLED: "That booking was cancelled.", EXPIRED: "That booking expired unpaid.", NO_SHOW: "That booking was marked as a no-show." };
  back("/portal/checkin", { err: why[res.reason] ?? "That ticket cannot be checked in." });
}

export async function closureAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const date = str(fd, "date", 10);
  const here = `/portal/calendar?date=${date}`;
  const start = parseHhmm(str(fd, "from", 5));
  const end = parseHhmm(str(fd, "to", 5));
  const resource = await q1<any>("SELECT id FROM resources WHERE id = $1 AND outlet_id = $2", [str(fd, "resource", 60), ctx.outlet.id]);
  if (!isDate(date) || start == null || end == null || end <= start || start % 15 || end % 15 || !resource) back(here, { err: "Choose a court and a valid time range on 15 minute marks." });
  try {
    await addClosure(ctx.outlet.id, { resourceId: resource.id, date, startMin: start, endMin: end, reason: str(fd, "reason", 120) || "Blocked" });
  } catch (e) {
    if (e instanceof BookingError) back(here, { err: "That time overlaps a booking or another block." });
    throw e;
  }
  await audit(ctx, "closure.created", `${date} ${str(fd, "from")} to ${str(fd, "to")}`);
  back(here, { ok: "Time blocked." });
}

export async function removeClosureAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  await q("DELETE FROM closures WHERE id = $1 AND outlet_id = $2", [str(fd, "id", 60), ctx.outlet.id]);
  back(`/portal/calendar?date=${str(fd, "date", 10)}`, { ok: "Block removed." });
}

export async function moveBookingAction(fd: FormData) {
  const ctx = await portalCtx();
  const id = str(fd, "id", 60);
  const here = `/portal/bookings/move?id=${id}`;
  const date = str(fd, "date", 10);
  const start = parseHhmm(str(fd, "time", 5));
  if (!isDate(date) || start == null || start % 15 !== 0) back(here, { err: "Enter a valid date and a time on a 15 minute mark." });
  const resourceId = str(fd, "resource", 60);
  try {
    const { booking } = await rescheduleBooking({ bookingId: id, outlet: ctx.outlet, date, startMin: start, resourceId: resourceId || null });
    await sendMoved(booking.id).catch(() => {});
    await emit(ctx.business.id, "booking.moved", { code: booking.code, date: booking.date, start_min: booking.start_min });
    await audit(ctx, "booking.moved", `${booking.code} to ${date} ${str(fd, "time", 5)}`);
    back(`/portal/bookings?date=${date}`, { ok: `Booking ${booking.code} moved. The customer has been told.` });
  } catch (e) {
    if (e instanceof BookingError) {
      const msg: Record<string, string> = { SLOT_TAKEN: "That time is already taken. The booking was left where it was.", CLOSED: "The outlet is closed at that time.", PAST: "That time has passed.", NOT_FOUND: "That booking or court cannot be used.", INVALID: "That date is not bookable.", TOO_LATE: "Too late to move that booking." };
      back(here, { err: msg[e.code] });
    }
    throw e;
  }
}

export async function refundAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const pay = await q1<any>("SELECT * FROM payments WHERE id = $1 AND outlet_id = ANY($2) AND status = 'refund_due'", [str(fd, "id", 60), ctx.outlets.map((o) => o.id)]);
  if (!pay) back("/portal/refunds", { err: "That refund is no longer waiting." });
  if (str(fd, "op") === "manual") {
    if (!atLeast(ctx, "owner")) back("/portal/refunds", { err: "Only the owner can confirm a refund made outside the system." });
    await q("UPDATE payments SET status = 'refunded' WHERE id = $1", [pay.id]);
    await creditCommission({ query: q }, pay.id);
    if (pay.booking_id) await q("UPDATE bookings SET paid_cents = GREATEST(0, paid_cents - $2) WHERE id = $1", [pay.booking_id, pay.amount_cents]);
    await audit(ctx, "refund.manual", `${pay.amount_cents} sen, payment ${pay.id}`);
    back("/portal/refunds", { ok: "Marked as refunded." });
  }
  const ok = await refundPayment(pay.id);
  await audit(ctx, "refund.retry", `${pay.amount_cents} sen, ${ok ? "sent" : "failed"}`);
  back("/portal/refunds", ok ? { ok: "Refund sent through HitPay." } : { err: "HitPay did not accept the refund. Check that online payment is connected and the payment is recent enough to refund, or refund it from your HitPay dashboard and mark it here." });
}
