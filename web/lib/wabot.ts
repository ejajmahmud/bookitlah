import { q, q1 } from "@/lib/db";
import { askAssistant, plainBrief } from "@/lib/ai";
import { customerCancel } from "@/lib/cancel";
import { addClosure, availability, BookingError, cancelBooking, canCustomerCancel, createBooking, getBookingByCode } from "@/lib/booking";
import { notifyVenue, sendCampaign, sendCancellation } from "@/lib/messages";
import { LIVE } from "@/lib/public";
import { logInbound, sendWhatsApp } from "@/lib/notify";
import { startBookingPayment } from "@/lib/payments";
import { hasFeature } from "@/lib/plans";
import { snapshot } from "@/lib/reports";
import { addDays, appUrl, fmtDate, fmtTime, isDate, myNow, normPhone, parseHhmm, rm } from "@/lib/util";

type State = { step?: string; outletId?: string; serviceId?: string; date?: string; slots?: number[] };

async function getState(phone: string): Promise<State> {
  const row = await q1<any>("SELECT state FROM wa_sessions WHERE phone = $1 AND updated_at > now() - interval '30 minutes'", [phone]);
  return (row?.state as State) ?? {};
}

async function setState(phone: string, state: State) {
  await q("INSERT INTO wa_sessions (phone, state) VALUES ($1, $2) ON CONFLICT (phone) DO UPDATE SET state = $2, updated_at = now()", [phone, JSON.stringify(state)]);
}

function parseDate(text: string): string | null {
  const t = text.trim().toLowerCase();
  const now = myNow().date;
  if (["today", "hari ini", "1"].includes(t)) return now;
  if (["tomorrow", "esok", "2"].includes(t)) return addDays(now, 1);
  if (isDate(t)) return t;
  const m = /^(\d{1,2})[\/\-.](\d{1,2})$/.exec(t);
  if (m) {
    const year = Number(now.slice(0, 4));
    let d = `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (isDate(d) && d < now) d = `${year + 1}${d.slice(4)}`;
    return isDate(d) ? d : null;
  }
  return null;
}

/** Owner commands: brief, revenue, bookings, block, fill, or any question for the assistant. */
async function boss(business: any, text: string): Promise<string> {
  const outlets = await q<any>("SELECT * FROM outlets WHERE business_id = $1 ORDER BY created_at", [business.id]);
  const t = text.trim().toLowerCase();
  if (["help", "menu", "?"].includes(t)) {
    return "Boss commands:\nBRIEF - today and yesterday\nBOOKINGS - today's list\nBLOCK <court> <HH:MM>-<HH:MM> [today|tomorrow] - block a slot\nFILL <message> - send an offer to recent customers\nOr just ask a question about your business.";
  }
  if (["brief", "today", "revenue", "hi", "hello"].includes(t)) return plainBrief(await snapshot(business, outlets));
  if (t === "bookings") {
    const rows = await q<any>(
      `SELECT b.start_min, b.service_name, b.status, c.name FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id
       WHERE b.business_id = $1 AND b.date = $2 AND b.status IN ('confirmed','checked_in','pending') ORDER BY b.start_min LIMIT 30`,
      [business.id, myNow().date]
    );
    return rows.length ? rows.map((r) => `${fmtTime(r.start_min)} ${r.name ?? "Guest"} - ${r.service_name} (${r.status})`).join("\n") : "No bookings today yet.";
  }
  const block = /^block\s+(.+?)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})(?:\s+(\S+))?$/i.exec(text.trim());
  if (block) {
    const date = parseDate(block[4] ?? "today") ?? myNow().date;
    const start = parseHhmm(block[2]);
    const end = parseHhmm(block[3]);
    const res = await q1<any>("SELECT r.* FROM resources r WHERE r.outlet_id = ANY($1) AND lower(r.name) = lower($2)", [outlets.map((o) => o.id), block[1].trim()]);
    if (!res || start == null || end == null || end <= start || start % 15 || end % 15) return "I could not read that. Example: BLOCK Court 1 20:00-22:00 tomorrow";
    try {
      await addClosure(res.outlet_id, { resourceId: res.id, date, startMin: start, endMin: end, reason: "Blocked by owner on WhatsApp" });
      return `${res.name} is blocked on ${fmtDate(date)} from ${fmtTime(start)} to ${fmtTime(end)}.`;
    } catch (e) {
      return e instanceof BookingError ? "That time already has a booking, so it was not blocked." : "Could not block that slot.";
    }
  }
  if (t.startsWith("fill")) {
    const msg = text.trim().slice(4).trim() || "We have free slots today. Book now and skip the queue.";
    const outlet = outlets[0];
    const customers = await q<any>(
      "SELECT * FROM customers WHERE business_id = $1 AND marketing_ok AND (last_nudge_at IS NULL OR last_nudge_at < now() - interval '3 days') ORDER BY last_visit_at DESC NULLS LAST LIMIT 30",
      [business.id]
    );
    let sent = 0;
    for (const c of customers) if (await sendCampaign(outlet, business, c, "slot_filler", msg)) sent++;
    return `Offer sent to ${sent} customer${sent === 1 ? "" : "s"}.`;
  }
  return (await askAssistant(business, outlets, text)).answer;
}

/** Customer conversation: BOOK <venue>, pick a service, a day and a time; MY for bookings; CANCEL <code>. */
async function customer(phone: string, text: string): Promise<string> {
  const t = text.trim();
  const lower = t.toLowerCase();
  const state = await getState(phone);

  if (["stop", "unsubscribe", "berhenti"].includes(lower)) {
    await q("UPDATE customers SET marketing_ok = false WHERE phone = $1", [phone]);
    return "You will not receive offers any more. Booking confirmations and reminders still arrive.";
  }
  if (["my", "my bookings", "bookings"].includes(lower)) {
    const rows = await q<any>(
      `SELECT b.code, b.date, b.start_min, b.service_name, o.name FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN outlets o ON o.id = b.outlet_id
       WHERE c.phone = $1 AND b.status IN ('confirmed','pending') AND b.date >= $2 ORDER BY b.date, b.start_min LIMIT 8`,
      [phone, myNow().date]
    );
    return rows.length ? rows.map((r) => `${r.code}: ${r.name}, ${r.service_name}, ${fmtDate(r.date)} ${fmtTime(r.start_min)}`).join("\n") + "\nTo cancel, send CANCEL and the code." : "You have no upcoming bookings.";
  }
  const cancel = /^cancel\s+([a-z0-9]+)$/i.exec(t);
  if (cancel) {
    const b = await getBookingByCode(cancel[1]);
    if (!b || normPhone(b.customer_phone) !== phone) return "I could not find that booking under your number.";
    if (!canCustomerCancel(b)) return `It is too late to cancel ${b.code} here. Please contact ${b.outlet_name}.`;
    await customerCancel(b);
    return `Booking ${b.code} is cancelled. Anything you paid online goes back to your original payment method.`;
  }

  const book = /^(?:book|tempah)\s+(.+)$/i.exec(t);
  if (book) {
    const key = book[1].trim().toLowerCase();
    const outlet = await q1<any>(
      `SELECT o.*, b.plan, b.status AS biz_status, b.trial_ends_at FROM outlets o JOIN businesses b ON b.id = o.business_id
       WHERE ${LIVE} AND (o.slug = $1 OR lower(o.name) LIKE $2) ORDER BY (o.slug = $1) DESC LIMIT 1`,
      [key.replace(/\s+/g, "-"), `%${key}%`]
    );
    if (!outlet) return "I could not find that venue. Send BOOK and the venue name, or browse " + appUrl() + "/explore";
    if (!hasFeature({ plan: outlet.plan, status: outlet.biz_status, trial_ends_at: outlet.trial_ends_at }, "whatsapp")) return `${outlet.name} takes bookings here: ${appUrl()}/v/${outlet.slug}`;
    const services = await q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name LIMIT 9", [outlet.id]);
    if (!services.length) return `${outlet.name} has nothing to book yet.`;
    await setState(phone, { step: "service", outletId: outlet.id });
    return `${outlet.name}\nReply with a number:\n` + services.map((s, i) => `${i + 1}. ${s.name} - ${rm(s.price_cents)}`).join("\n");
  }

  if (state.step && state.outletId) {
    const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [state.outletId]);
    const business = outlet ? await q1<any>("SELECT * FROM businesses WHERE id = $1", [outlet.business_id]) : null;
    if (!outlet || !business) return "Something went wrong. Send BOOK and the venue name to start again.";
    if (state.step === "service") {
      const services = await q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name LIMIT 9", [outlet.id]);
      const s = services[Number(t) - 1];
      if (!s) return "Reply with the number of the service.";
      await setState(phone, { ...state, step: "date", serviceId: s.id });
      return "Which day? Reply TODAY, TOMORROW or a date like 25/12.";
    }
    const service = await q1<any>("SELECT * FROM services WHERE id = $1", [state.serviceId]);
    if (!service) return "Send BOOK and the venue name to start again.";
    if (state.step === "date") {
      const date = parseDate(t);
      if (!date) return "I could not read that day. Reply TODAY, TOMORROW or a date like 25/12.";
      const slots = (await availability(outlet, service, date, business)).slice(0, 12);
      if (!slots.length) return `Nothing free on ${fmtDate(date)}. Reply with another day.`;
      await setState(phone, { ...state, step: "time", date, slots: slots.map((s) => s.start) });
      return `${fmtDate(date)}. Reply with a number:\n` + slots.map((s, i) => `${i + 1}. ${fmtTime(s.start)} - ${rm(s.cents)}`).join("\n");
    }
    if (state.step === "time" && state.date && state.slots) {
      const start = state.slots[Number(t) - 1];
      if (start == null) return "Reply with the number of the time you want.";
      const known = await q1<any>("SELECT name, email FROM customers WHERE business_id = $1 AND phone = $2", [business.id, phone]);
      try {
        const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: state.date, startMin: start, customer: { name: known?.name ?? "WhatsApp guest", phone, email: known?.email }, source: "whatsapp" });
        await setState(phone, {});
        if (booking.status === "pending") {
          const url = await startBookingPayment(booking, outlet, { name: known?.name, email: known?.email, phone });
          return `Almost done. Pay the ${rm(booking.deposit_cents)} deposit within 15 minutes to keep your slot:\n${url}\nCode ${booking.code}`;
        }
        await notifyVenue(booking.id, "booked").catch(() => {});
        return `Booked. ${service.name} at ${outlet.name}, ${fmtDate(state.date)} ${fmtTime(start)}.\nCode ${booking.code}\nTicket: ${appUrl()}/booking/${booking.code}`;
      } catch (e) {
        if (e instanceof BookingError && e.code === "SLOT_TAKEN") return "Someone just took that time. Reply with the day again to see what is left.";
        return "I could not make that booking. Please try again or book at " + `${appUrl()}/v/${outlet.slug}`;
      }
    }
  }
  return "Hi, this is BookItLah.\nSend BOOK and a venue name to book.\nSend MY to see your bookings.\nSend CANCEL and your code to cancel.";
}

export async function handleInbound(from: string, text: string) {
  const phone = normPhone(from);
  if (!phone || !text) return;
  const business = await q1<any>("SELECT * FROM businesses WHERE wa_owner_phone = $1 LIMIT 1", [phone]);
  await logInbound({ businessId: business?.id ?? null, kind: business ? "boss" : "customer" }, phone, text);
  let reply: string;
  try {
    reply = business && hasFeature(business, "boss_whatsapp") && !/^(book|tempah|my|cancel)\b/i.test(text.trim()) ? await boss(business, text) : await customer(phone, text);
  } catch {
    reply = "Sorry, something went wrong on our side. Please try again in a moment.";
  }
  await sendWhatsApp({ businessId: business?.id ?? null, kind: "reply" }, phone, reply, { reply: true });
  return reply;
}
