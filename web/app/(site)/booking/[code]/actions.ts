"use server";

import { rentalForBooking } from "@/lib/rentals";
import { rateLimit } from "@/lib/accounts";
import { q, q1 } from "@/lib/db";
import { BookingError, canCustomerCancel, getBookingByCode, rescheduleBooking } from "@/lib/booking";
import { customerCancel } from "@/lib/cancel";
import { emit } from "@/lib/events";
import { back, int, str } from "@/lib/form";
import { notifyVenue, sendMoved } from "@/lib/messages";
import { startBookingPayment } from "@/lib/payments";
import { canCustomerMove, farEnough, moveRefusalText, MAX_CUSTOMER_MOVES } from "@/lib/selfservice";
import { clientIp } from "@/lib/session";
import { fmtDate, fmtTime, isDate } from "@/lib/util";
import { redirect } from "next/navigation";

export async function payNowAction(fd: FormData) {
  const b = await getBookingByCode(str(fd, "code", 12));
  if (!b) redirect("/explore");
  const here = `/booking/${b.code}`;
  if (b.status !== "pending") back(here);
  const existing = await q1<any>("SELECT checkout_url FROM payments WHERE booking_id = $1 AND status = 'pending' AND checkout_url <> '' ORDER BY created_at DESC LIMIT 1", [b.id]);
  if (existing) redirect(existing.checkout_url);
  const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [b.outlet_id]);
  let url: string;
  try {
    url = await startBookingPayment(b, outlet, { name: b.customer_name, email: b.customer_email, phone: b.customer_phone });
  } catch {
    back(here, { err: "The payment page could not be opened. Please try again in a moment or contact the venue." });
  }
  redirect(url);
}

export async function cancelAction(fd: FormData) {
  const b = await getBookingByCode(str(fd, "code", 12));
  if (!b) redirect("/explore");
  const here = `/booking/${b.code}`;
  if (!(await rateLimit(`cancel:${await clientIp()}`, 10, 3600))) back(here, { err: "Please try again later." });
  if (!canCustomerCancel(b)) back(here, { err: `Online cancellation closes ${b.cancel_hours} hours before the slot. Please contact the venue.` });
  await customerCancel(b);
  back(here, { ok: "Your booking is cancelled. Any deposit paid online goes back to your original payment method." });
}

export async function reviewAction(fd: FormData) {
  const b = await getBookingByCode(str(fd, "code", 12));
  if (!b) redirect("/explore");
  const here = `/booking/${b.code}`;
  const rating = int(fd, "rating", 0);
  if (!["checked_in", "completed"].includes(b.status)) back(here, { err: "You can rate a visit after you have checked in." });
  if (rating < 1 || rating > 5) back(here, { err: "Choose a rating from 1 to 5." });
  await q(
    "INSERT INTO reviews (outlet_id, booking_id, name, rating, comment) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (booking_id) DO UPDATE SET rating = $4, comment = $5",
    [b.outlet_id, b.id, (b.customer_name ?? "Guest").split(" ")[0], rating, str(fd, "comment", 600)]
  );
  back(here, { ok: "Thank you for your rating." });
}

const MOVE_ERRORS: Record<string, string> = {
  SLOT_TAKEN: "That time was just taken. Please choose another one.",
  CLOSED: "The venue is closed at that time. Please choose another one.",
  PAST: "That time has already passed. Please choose another one.",
  NOT_FOUND: "This booking can no longer be changed online. Please contact the venue.",
  INVALID: "That time is not available. Please choose another one.",
  PROMO: "That time has a different price, so it cannot be swapped here. Cancel this booking and make a new one, or contact the venue.",
  TOO_LATE: "This booking has already been changed the maximum number of times. Contact the venue to change it again.",
};

/** The customer moves their own booking to another free time. The price stays the same. */
export async function changeTimeAction(fd: FormData) {
  const b = await getBookingByCode(str(fd, "code", 12));
  if (!b) redirect("/explore");
  const here = `/booking/${b.code}`;
  const date = str(fd, "date", 10);
  const picker = `${here}?change=1${isDate(date) ? `&date=${date}` : ""}`;
  if (!(await rateLimit(`move:${await clientIp()}`, 10, 3600))) back(here, { err: "Please try again later." });
  if (!canCustomerCancel(b)) back(here, { err: `Online changes close ${b.cancel_hours} hours before the slot. Please contact the venue.` });
  const allowed = canCustomerMove(b);
  if (!allowed.ok) back(here, { err: moveRefusalText(allowed.reason, b) });
  // A dress is reserved for set dates, so its collection can only move on the same day.
  if (date !== b.date && (await rentalForBooking(b.id))) back(here, { err: "Your dress is reserved for these dates. To change the day, please call the shop." });
  const raw = str(fd, "start", 5);
  const startMin = /^\d{1,4}$/.test(raw) ? Number(raw) : -1;
  if (!isDate(date) || startMin < 0 || startMin >= 1440) back(picker, { err: "Choose a new day and time." });
  if (date === b.date && startMin === b.start_min) back(picker, { err: "That is the time you already have." });
  if (!farEnough(date, startMin, b.cancel_hours)) back(picker, { err: `The new time must be at least ${b.cancel_hours} hours from now.` });
  const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [b.outlet_id]);
  if (!outlet) back(here, { err: "Contact the venue to change this booking." });
  let failed = "";
  try {
    await rescheduleBooking({ bookingId: b.id, outlet, date, startMin, maxMoves: MAX_CUSTOMER_MOVES, byCustomer: true });
  } catch (err) {
    if (!(err instanceof BookingError)) throw err;
    failed = MOVE_ERRORS[err.code] ?? MOVE_ERRORS.INVALID;
  }
  if (failed) back(picker, { err: failed });
  await sendMoved(b.id, "customer").catch(() => {});
  await notifyVenue(b.id, "moved").catch(() => {});
  await emit(b.business_id, "booking.moved", { code: b.code, date, start_min: startMin }).catch(() => {});
  back(here, { ok: `Your booking is now on ${fmtDate(date)} at ${fmtTime(startMin)}. The price is the same.` });
}
