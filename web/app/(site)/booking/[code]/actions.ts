"use server";

import { rateLimit } from "@/lib/accounts";
import { q, q1 } from "@/lib/db";
import { cancelBooking, canCustomerCancel, getBookingByCode } from "@/lib/booking";
import { emit } from "@/lib/events";
import { back, int, str } from "@/lib/form";
import { notifyVenue, offerWaitlist, sendCancellation } from "@/lib/messages";
import { refundPayment, startBookingPayment } from "@/lib/payments";
import { clientIp } from "@/lib/session";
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
  const done = await cancelBooking(b.id);
  if (done) {
    const pays = await q<any>("SELECT id FROM payments WHERE booking_id = $1 AND status = 'paid' AND online", [b.id]);
    for (const p of pays) await refundPayment(p.id).catch(() => {});
    await sendCancellation(b.id).catch(() => {});
    await notifyVenue(b.id, "cancelled").catch(() => {});
    await offerWaitlist(b.outlet_id, b.date, b.start_min, b.end_min).catch(() => {});
    await emit(b.business_id, "booking.cancelled", { code: b.code, date: b.date, start_min: b.start_min });
  }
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
