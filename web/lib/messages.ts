import { q, q1 } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { reachCustomer, sendEmail, sendWhatsApp } from "@/lib/notify";
import { hasFeature } from "@/lib/plans";
import { appUrl, escapeHtml, fmtDate, fmtTime, rm } from "@/lib/util";

async function load(bookingId: string) {
  return q1<any>(
    `SELECT b.*, o.name AS outlet_name, o.address AS outlet_address, o.google_review_url, o.slug AS outlet_slug,
            r.name AS resource_name, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
            bz.plan, bz.status AS biz_status, bz.trial_ends_at
     FROM bookings b JOIN outlets o ON o.id = b.outlet_id JOIN resources r ON r.id = b.resource_id
     JOIN businesses bz ON bz.id = b.business_id LEFT JOIN customers c ON c.id = b.customer_id WHERE b.id = $1`,
    [bookingId]
  );
}

function scope(b: any, kind: string) {
  return { businessId: b.business_id, outletId: b.outlet_id, kind, whatsapp: hasFeature({ plan: b.plan, status: b.biz_status, trial_ends_at: b.trial_ends_at }, "whatsapp") };
}

function summary(b: any) {
  return `${b.service_name}, ${fmtDate(b.date)} at ${fmtTime(b.start_min)}, ${b.resource_name}`;
}

export async function sendBookingConfirmation(bookingId: string) {
  const b = await load(bookingId);
  if (!b) return;
  const url = `${appUrl()}/booking/${b.code}`;
  const balance = Math.max(0, b.price_cents - b.paid_cents);
  await reachCustomer(
    scope(b, "confirmation"),
    { phone: b.customer_phone, email: b.customer_email },
    `Booking confirmed at ${b.outlet_name}\n${summary(b)}\nCode ${b.code}\nTicket: ${url}`,
    {
      subject: `Booking confirmed at ${b.outlet_name} (${b.code})`,
      title: "Your booking is confirmed",
      bodyHtml: `<p><strong>${escapeHtml(b.outlet_name)}</strong><br>${escapeHtml(summary(b))}</p>
        <p>Booking code: <strong>${b.code}</strong><br>Paid: ${rm(b.paid_cents)}${balance ? `<br>Balance to pay at the counter: ${rm(balance)}` : ""}</p>
        <p>Show the QR ticket to staff when you arrive.</p>`,
      ctaLabel: "Open ticket",
      ctaUrl: url,
    }
  );
}

export async function sendReminder(bookingId: string) {
  const b = await load(bookingId);
  if (!b) return;
  await reachCustomer(
    scope(b, "reminder"),
    { phone: b.customer_phone, email: b.customer_email },
    `Reminder: ${b.outlet_name}\n${summary(b)}\nTicket: ${appUrl()}/booking/${b.code}`,
    {
      subject: `Reminder: ${b.outlet_name} at ${fmtTime(b.start_min)}`,
      title: "See you soon",
      bodyHtml: `<p>This is a reminder of your booking at <strong>${escapeHtml(b.outlet_name)}</strong>.</p><p>${escapeHtml(summary(b))}</p>`,
      ctaLabel: "Open ticket",
      ctaUrl: `${appUrl()}/booking/${b.code}`,
    }
  );
  await q("UPDATE bookings SET reminder_sent_at = now() WHERE id = $1", [b.id]);
}

export async function sendCancellation(bookingId: string) {
  const b = await load(bookingId);
  if (!b) return;
  await reachCustomer(scope(b, "cancellation"), { phone: b.customer_phone, email: b.customer_email }, `Your booking ${b.code} at ${b.outlet_name} was cancelled.\n${summary(b)}`, {
    subject: `Booking ${b.code} cancelled`,
    title: "Your booking was cancelled",
    bodyHtml: `<p><strong>${escapeHtml(b.outlet_name)}</strong><br>${escapeHtml(summary(b))}</p><p>If you paid a deposit and cancelled inside the free cancellation window, it is returned to your original payment method.</p>`,
    ctaLabel: "Book again",
    ctaUrl: `${appUrl()}/v/${b.outlet_slug}`,
  });
}

export async function askForReview(bookingId: string) {
  const b = await load(bookingId);
  if (!b) return;
  const url = `${appUrl()}/booking/${b.code}#review`;
  await reachCustomer(scope(b, "review"), { phone: b.customer_phone, email: b.customer_email }, `Thanks for visiting ${b.outlet_name}. How was it? Leave a quick rating: ${url}`, {
    subject: `How was ${b.outlet_name}?`,
    title: "How was your visit?",
    bodyHtml: `<p>Thanks for visiting <strong>${escapeHtml(b.outlet_name)}</strong>. A quick rating helps other customers and the team.</p>`,
    ctaLabel: "Rate your visit",
    ctaUrl: url,
  });
  await q("UPDATE bookings SET review_asked_at = now() WHERE id = $1", [b.id]);
}

/** Tell people on the waitlist that a slot has opened. First come, first served. */
export async function offerWaitlist(outletId: string, date: string, startMin: number, endMin: number) {
  const outlet = await q1<any>("SELECT o.*, b.plan, b.status AS biz_status, b.trial_ends_at FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE o.id = $1", [outletId]);
  if (!outlet || !hasFeature({ plan: outlet.plan, status: outlet.biz_status, trial_ends_at: outlet.trial_ends_at }, "growth")) return 0;
  const waiting = await q<any>(
    "SELECT * FROM waitlist WHERE outlet_id = $1 AND date = $2 AND status = 'waiting' AND start_min < $4 AND end_min > $3 ORDER BY created_at LIMIT 10",
    [outletId, date, startMin, endMin]
  );
  const url = `${appUrl()}/v/${outlet.slug}?date=${date}`;
  for (const w of waiting) {
    await reachCustomer(
      { businessId: outlet.business_id, outletId, kind: "waitlist", whatsapp: true },
      { phone: w.phone, email: w.email },
      `A slot just opened at ${outlet.name} on ${fmtDate(date)} at ${fmtTime(startMin)}. Book it here before someone else does: ${url}`,
      {
        subject: `A slot opened at ${outlet.name}`,
        title: "A slot just opened",
        bodyHtml: `<p>${escapeHtml(outlet.name)} has a free slot on <strong>${fmtDate(date)} at ${fmtTime(startMin)}</strong>. It goes to whoever books first.</p>`,
        ctaLabel: "Book this slot",
        ctaUrl: url,
      }
    );
    await q("UPDATE waitlist SET status = 'offered', offered_at = now() WHERE id = $1", [w.id]);
  }
  return waiting.length;
}

/** Send one marketing message (slot filler or win-back) to a customer who allows marketing. */
export async function sendCampaign(outlet: any, business: any, customer: any, kind: "slot_filler" | "winback", text: string) {
  if (!customer.marketing_ok) return false;
  const url = `${appUrl()}/v/${outlet.slug}`;
  const ok = await reachCustomer(
    { businessId: business.id, outletId: outlet.id, kind, whatsapp: hasFeature(business, "whatsapp") },
    { phone: customer.phone, email: customer.email },
    `${text}\nBook: ${url}\nReply STOP to opt out.`,
    { subject: `${outlet.name}: ${text.slice(0, 60)}`, title: escapeHtml(outlet.name), bodyHtml: `<p>${escapeHtml(text)}</p><p style="font-size:12px;color:#71717a;">You receive this because you booked with ${escapeHtml(outlet.name)}. <a href="${appUrl()}/unsubscribe/${customer.id}">Unsubscribe</a>.</p>`, ctaLabel: "Book now", ctaUrl: url }
  );
  if (ok) await q("UPDATE customers SET last_nudge_at = now() WHERE id = $1", [customer.id]);
  return ok;
}

export async function notifyOwner(business: any, text: string, subject: string) {
  const owner = await q1<any>("SELECT email FROM users WHERE id = $1", [business.owner_user_id]);
  if (hasFeature(business, "boss_whatsapp") && business.wa_owner_phone) {
    if (await sendWhatsApp({ businessId: business.id, kind: "owner" }, business.wa_owner_phone, text)) return;
  }
  if (owner?.email) await sendEmail({ businessId: business.id, kind: "owner" }, owner.email, subject, { title: subject, bodyHtml: `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`, ctaLabel: "Open portal", ctaUrl: `${appUrl()}/portal` });
}

export async function sendMoved(bookingId: string, by: "venue" | "customer" = "venue") {
  const b = await load(bookingId);
  if (!b) return;
  const url = `${appUrl()}/booking/${b.code}`;
  await reachCustomer(scope(b, "moved"), { phone: b.customer_phone, email: b.customer_email }, `Your booking ${b.code} at ${b.outlet_name} has moved.\nNew time: ${summary(b)}\nTicket: ${url}`, {
    subject: `Your booking at ${b.outlet_name} has a new time (${b.code})`,
    title: "Your booking has a new time",
    bodyHtml: `<p>${by === "customer" ? `Your booking at <strong>${escapeHtml(b.outlet_name)}</strong> has been moved, as you asked.` : `<strong>${escapeHtml(b.outlet_name)}</strong> moved your booking.`}</p><p>New time: <strong>${escapeHtml(summary(b))}</strong></p><p>Your ticket and QR code are unchanged.${by === "customer" ? "" : " If the new time does not suit you, contact the venue."}</p>`,
    ctaLabel: "Open ticket",
    ctaUrl: url,
  });
}

/** Tell the venue's owner and managers about something a customer did online. Respects the outlet's alert setting. */
export async function notifyVenue(bookingId: string, what: "booked" | "cancelled" | "moved") {
  const b = await load(bookingId);
  if (!b) return;
  // The in-app notification always goes out, even when email alerts are switched off.
  await notify(b.business_id, {
    outletId: b.outlet_id,
    kind: what === "booked" ? "booking" : what === "moved" ? "moved" : "cancel",
    title: what === "booked" ? `New online booking: ${b.customer_name ?? "Guest"}` : what === "moved" ? `Booking moved by the customer: ${b.code}` : `Booking cancelled by the customer: ${b.code}`,
    body: what === "booked" ? `${summary(b)}. Code ${b.code}.` : `${b.customer_name ?? "Guest"}, ${summary(b)}.`,
    href: `/portal/bookings?date=${b.date}`,
  });
  const outlet = await q1<any>("SELECT notify_email FROM outlets WHERE id = $1", [b.outlet_id]);
  if (!outlet?.notify_email) return;
  const people = await q<{ email: string }>(
    `SELECT DISTINCT u.email FROM members m JOIN users u ON u.id = m.user_id
     WHERE m.business_id = $1 AND m.active AND m.role IN ('owner','manager') AND (m.outlet_id IS NULL OR m.outlet_id = $2)`,
    [b.business_id, b.outlet_id]
  );
  const title = what === "booked" ? `New online booking: ${b.customer_name ?? "Guest"}, ${fmtTime(b.start_min)} ${fmtDate(b.date)}` : what === "moved" ? `Booking moved by the customer: ${b.code}, now ${fmtTime(b.start_min)} ${fmtDate(b.date)}` : `Booking cancelled by the customer: ${b.code}`;
  const body = `<p><strong>${escapeHtml(b.customer_name ?? "Guest")}</strong>${b.customer_phone ? ` (+${escapeHtml(b.customer_phone)})` : ""}</p><p>${escapeHtml(summary(b))}</p><p>Code ${b.code} · total ${rm(b.price_cents)} · paid online ${rm(b.paid_cents)}</p>`;
  for (const p of people) {
    await sendEmail({ businessId: b.business_id, outletId: b.outlet_id, kind: `venue_${what}` }, p.email, title, { title: what === "booked" ? "New online booking" : what === "moved" ? "A customer changed their time" : "A customer cancelled", bodyHtml: body, ctaLabel: "Open bookings", ctaUrl: `${appUrl()}/portal/bookings?date=${b.date}` });
  }
}
