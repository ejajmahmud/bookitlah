"use server";

import { rateLimit } from "@/lib/accounts";
import { q } from "@/lib/db";
import { BookingError, createBooking } from "@/lib/booking";
import { createRental, RentalError } from "@/lib/rentals";
import { emit } from "@/lib/events";
import { back, int, str } from "@/lib/form";
import { notifyVenue, sendBookingConfirmation } from "@/lib/messages";
import { startBookingPayment } from "@/lib/payments";
import { getVenue } from "@/lib/public";
import { clientIp, currentUser } from "@/lib/session";
import { isDate, normPhone } from "@/lib/util";
import { redirect } from "next/navigation";

export async function bookAction(fd: FormData) {
  const slug = str(fd, "slug", 80);
  const serviceId = str(fd, "service", 60);
  const date = str(fd, "date", 10);
  const counter = str(fd, "src", 10) === "counter";
  const here = `${str(fd, "base", 4) === "/v2" ? "/v2" : ""}/v/${slug}?service=${serviceId}&date=${date}${counter ? "&src=counter" : ""}`;
  const venue = await getVenue(slug);
  if (!venue) redirect("/explore");
  if (!(await rateLimit(`book:${await clientIp()}`, 12, 3600))) back(here, { err: "Too many bookings from this connection. Please try again later." });
  const start = int(fd, "start", -1);
  const name = str(fd, "name", 80);
  const phone = normPhone(str(fd, "phone", 30));
  const email = str(fd, "email", 160).toLowerCase();
  if (!isDate(date) || start < 0) back(here, { err: "Choose a time first." });
  if (name.length < 2) back(here, { err: "Enter your name." });
  if (phone.length < 10) back(here, { err: "Enter a valid mobile number." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back(here, { err: "Enter a valid email address. Your ticket and invoice are sent there." });
  const user = await currentUser();
  let result;
  try {
    const picked = venue.services.find((x: any) => x.id === serviceId);
    if (picked?.kind === "collection") {
      // A dress collection: the dress is reserved for its dates and the pick-up time is booked, together.
      if (counter) back(here, { err: "Ask the staff at the counter to reserve the dress for you." });
      const itemId = str(fd, "item", 60);
      if (!itemId) back(here, { err: "Choose your dress first." });
      result = await createRental({ outlet: venue.outlet, business: venue.business, itemId, serviceId, date, startMin: start, customer: { name, phone, email, userId: user?.id ?? null }, source: "online", notes: str(fd, "notes", 200) });
    } else
    result = await createBooking({
      outlet: venue.outlet,
      business: venue.business,
      serviceId,
      date,
      startMin: start,
      customer: { name, phone, email, userId: user?.id ?? null },
      source: counter ? "counter_qr" : "online",
      addonIds: fd.getAll("addon").map(String).slice(0, 10),
      notes: str(fd, "notes", 300),
      promoCode: str(fd, "promo", 40),
      resourceId: str(fd, "resource", 60) || null,
      pax: int(fd, "pax", 1),
    });
  } catch (e) {
    if (e instanceof RentalError) {
      back(here, { err: e.code === "ITEM_BUSY" ? "Someone just reserved that dress for these dates. Please choose another dress or another day." : "That dress cannot be reserved. Please choose another." });
    }
    if (e instanceof BookingError) {
      back(here, { err: e.code === "SLOT_TAKEN" ? "Someone just took that time. Please pick another." : e.code === "PAST" ? "That time has already passed." : e.code === "PROMO" ? "That promo code is not valid for this booking." : "That time is not available." });
    }
    throw e;
  }
  const { booking } = result;
  if (booking.status === "pending") {
    let url: string;
    try {
      url = await startBookingPayment(booking, venue.outlet, { name, email, phone });
    } catch {
      redirect(`/booking/${booking.code}?err=${encodeURIComponent("We could not open the payment page. Use Pay now to try again; your slot is held for 15 minutes.")}`);
    }
    redirect(url);
  }
  await sendBookingConfirmation(booking.id).catch(() => {});
  await notifyVenue(booking.id, "booked").catch(() => {});
  await emit(booking.business_id, "booking.confirmed", { code: booking.code, date: booking.date, start_min: booking.start_min, paid_cents: 0 });
  redirect(`/booking/${booking.code}`);
}

export async function waitlistAction(fd: FormData) {
  const slug = str(fd, "slug", 80);
  const date = str(fd, "date", 10);
  const here = `${str(fd, "base", 4) === "/v2" ? "/v2" : ""}/v/${slug}?service=${str(fd, "service", 60)}&date=${date}`;
  const venue = await getVenue(slug);
  if (!venue || !isDate(date)) redirect("/explore");
  if (!(await rateLimit(`wait:${await clientIp()}`, 10, 3600))) back(here, { err: "Please try again later." });
  const name = str(fd, "name", 80);
  const phone = normPhone(str(fd, "phone", 30));
  const email = str(fd, "email", 160).toLowerCase();
  if (name.length < 2 || (!phone && !email)) back(here, { err: "Enter your name and a mobile number or email." });
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) back(here, { err: "Enter one valid email address." });
  await q("INSERT INTO waitlist (outlet_id, service_id, name, phone, email, date) VALUES ($1,$2,$3,$4,$5,$6)", [venue.outlet.id, venue.services.find((s: any) => s.id === str(fd, "service", 60))?.id ?? null, name, phone, email, date]);
  back(here, { ok: "You are on the waitlist. We will message you as soon as a slot opens." });
}
