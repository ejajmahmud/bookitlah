import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { raiseInvoice, runBilling } from "../lib/billing";
import { availability, checkIn, createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { enrolLaunch, exitMinTermEarly, leaveLaunch, minPaidMonths, minTermMonthsLeft, setSetting, startMinTerm } from "../lib/launch";
import { soon } from "../lib/live";
import { type Category, createBusiness } from "../lib/onboarding";
import { refundPayment, settlePayment } from "../lib/payments";
import { addDays, myNow, seal } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);
let n = 0;

async function venue(category: Category, enrol: boolean) {
  const tag = `ap${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@plan.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Venue`, category, units: 2 });
  await q("UPDATE outlets SET published = true, gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  const b = enrol ? await enrolLaunch({ businessId: business.id, category, signerName: "Owner Name", signerEmail: user.email, userId: user.id, ip: "1.2.3.4" }) : business;
  return { user, business: b, outlet: (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]))!, service: (await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]))! };
}

async function payOnline(v: Awaited<ReturnType<typeof venue>>, startMin: number) {
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin, customer: { name: "C", email: "c@plan.test" }, source: "online" });
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [v.business.id, v.outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
  await settlePayment(pay.id, `p-${pay.id}`, "duitnow");
  return { booking, pay };
}

test("a refund after the commission was invoiced records a credit, which comes off the next commission invoice", async () => {
  const v = await venue("sports", true);
  const a = await payOnline(v, 600);
  const fee = (await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [a.pay.id]))!.fee_cents;
  assert.equal(fee, Math.round(a.pay.amount_cents * 0.05), "5% for a founding venue");
  // Invoice that commission, as the monthly run would for an earlier month.
  await q("UPDATE commissions SET month = '2000-01' WHERE payment_id = $1", [a.pay.id]);
  const first = await raiseInvoice((await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]))!);
  assert.equal(first.commission_cents, fee);
  await q("UPDATE sub_invoices SET status = 'paid' WHERE id = $1", [first.id]);

  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ id: "refund_1" }), { status: 200 })) as typeof fetch;
  try {
    assert.equal(await refundPayment(a.pay.id), true);
    assert.equal(await refundPayment(a.pay.id), false, "a second refund does nothing");
  } finally {
    globalThis.fetch = realFetch;
  }
  const credit = await q1<any>("SELECT * FROM commission_credits WHERE payment_id = $1", [a.pay.id]);
  assert.equal(credit.cents, fee);
  assert.equal(credit.sub_invoice_id, null);

  const b = await payOnline(v, 720);
  const c = await payOnline(v, 840);
  await q("UPDATE commissions SET month = '2000-02' WHERE payment_id = ANY($1)", [[b.pay.id, c.pay.id]]);
  const second = await raiseInvoice((await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]))!);
  assert.equal(second.commission_cents, 2 * fee - fee, "two new commissions less the credit");
  assert.equal((await q1<any>("SELECT sub_invoice_id FROM commission_credits WHERE payment_id = $1", [a.pay.id]))!.sub_invoice_id, second.id);
});

test("a refund before invoicing simply removes the commission, with no credit", async () => {
  const v = await venue("gaming", true);
  const a = await payOnline(v, 600);
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("{}", { status: 200 })) as typeof fetch;
  try {
    assert.equal(await refundPayment(a.pay.id), true);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(await q1("SELECT 1 AS x FROM commissions WHERE payment_id = $1", [a.pay.id]), null);
  assert.equal(await q1("SELECT 1 AS x FROM commission_credits WHERE payment_id = $1", [a.pay.id]), null);
});

test("minimum paid period: off by default, and when set a venue that cancels early is invoiced the months left", async () => {
  await setSetting("launch_min_paid_months", "0");
  assert.equal(await minPaidMonths(), 0);
  const free = await venue("salon", true);
  await leaveLaunch(free.business.id, "starter", "now");
  assert.equal(await startMinTerm(free.business.id), 0);
  assert.equal(await exitMinTermEarly(free.business.id), null, "no minimum set, so no invoice");

  await setSetting("launch_min_paid_months", "6");
  const v = await venue("salon", true);
  await leaveLaunch(v.business.id, "starter", "now");
  assert.equal(await startMinTerm(v.business.id), 6);
  await runBilling();
  const b = (await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]))!;
  assert.equal(minTermMonthsLeft(b.min_term_until), 6);
  assert.equal(minTermMonthsLeft(b.min_term_until, new Date(Date.now() + 200 * 86_400_000)), 0, "nothing owed once the period has passed");
  const out = (await exitMinTermEarly(v.business.id))!;
  assert.equal(out.months, 6);
  assert.equal(out.fee, 6 * 7900, "six months of Starter at RM79");
  assert.equal(out.invoice.plan, "exit");
  assert.equal(out.invoice.total_cents, 6 * 7900);
  assert.equal(await exitMinTermEarly(v.business.id), null, "charged once only");
  await setSetting("launch_min_paid_months", "0");
});

test("a customer can ask for one named chair, and sees only that chair's free times", async () => {
  const v = await venue("barber", false);
  const chairs = await q<any>("SELECT id FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [v.outlet.id]);
  assert.equal(chairs.length, 2);
  const first = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "A", email: "a@plan.test" }, source: "online", resourceId: chairs[1].id });
  assert.equal(first.booking.resource_id, chairs[1].id, "booked with the person asked for");
  const slots = await availability(v.outlet, v.service, tomorrow, v.business);
  const at10 = slots.find((s) => s.start === 600)!;
  assert.deepEqual(at10.free, [chairs[0].id], "the other chair is still free at that time");
  await assert.rejects(createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "B", email: "b@plan.test" }, source: "online", resourceId: chairs[1].id }), /SLOT_TAKEN/);
});

test("features whose service is not connected are labelled coming soon", () => {
  const env = { ...process.env };
  delete process.env.WHATSAPP_TOKEN; delete process.env.WHATSAPP_PHONE_ID; delete process.env.ANTHROPIC_API_KEY;
  assert.equal(soon("AI Assistant"), "AI Assistant (coming soon)");
  assert.equal(soon("WhatsApp bot and reminders"), "WhatsApp bot and reminders (coming soon)");
  assert.equal(soon("Boss on WhatsApp"), "Boss on WhatsApp (coming soon)");
  assert.equal(soon("Counter POS and inventory"), "Counter POS and inventory");
  assert.equal(soon("AI Assistant, unlimited staff accounts"), "AI Assistant (coming soon), unlimited staff accounts", "only the feature is marked");
  process.env.WHATSAPP_TOKEN = "t"; process.env.WHATSAPP_PHONE_ID = "1"; process.env.ANTHROPIC_API_KEY = "k";
  assert.equal(soon("AI Assistant"), "AI Assistant");
  assert.equal(soon("WhatsApp bot and reminders"), "WhatsApp bot and reminders");
  process.env = env;
});

test("per person and weekend pricing: a laser tag session for 6 on a Saturday", async () => {
  const v = await venue("gaming", false);
  await q("UPDATE services SET per_person = true, min_pax = 2, max_pax = 16, price_cents = 3000, weekend_price_cents = 4000, duration_min = 30 WHERE id = $1", [v.service.id]);
  await q("UPDATE outlets SET gateway_active = false, slot_minutes = 30 WHERE id = $1", [v.outlet.id]);
  const outlet = (await q1<any>("SELECT * FROM outlets WHERE id = $1", [v.outlet.id]))!;
  const service = (await q1<any>("SELECT * FROM services WHERE id = $1", [v.service.id]))!;
  let sat = tomorrow, tue = tomorrow;
  while (new Date(`${sat}T00:00:00Z`).getUTCDay() !== 6) sat = addDays(sat, 1);
  while (new Date(`${tue}T00:00:00Z`).getUTCDay() !== 2) tue = addDays(tue, 1);
  assert.equal((await availability(outlet, service, sat, v.business))[0].cents, 4000, "weekend rate per person");
  assert.equal((await availability(outlet, service, tue, v.business))[0].cents, 3000, "weekday rate per person");
  const a = await createBooking({ outlet, business: v.business, serviceId: service.id, date: sat, startMin: 600, customer: { name: "Group", email: "g@plan.test" }, source: "online", pax: 6 });
  assert.equal(a.booking.price_cents, 6 * 4000);
  assert.equal(a.booking.pax, 6);
  assert.match(a.booking.service_name, /, 6 pax$/);
  const b = await createBooking({ outlet, business: v.business, serviceId: service.id, date: tue, startMin: 600, customer: { name: "Big", email: "big@plan.test" }, source: "online", pax: 40 });
  assert.equal(b.booking.pax, 16, "capped at the most the arena takes");
  assert.equal(b.booking.price_cents, 16 * 3000);
  const c = await createBooking({ outlet, business: v.business, serviceId: service.id, date: tue, startMin: 660, customer: { name: "Solo", email: "solo@plan.test" }, source: "online" });
  assert.equal(c.booking.pax, 2, "at least the minimum group");
});

test("check-in accepts the ticket link a phone camera reads, the bare token and the typed booking code", async () => {
  const v = await venue("sports", false);
  await q("UPDATE outlets SET gateway_active = false WHERE id = $1", [v.outlet.id]);
  const outlet = (await q1<any>("SELECT * FROM outlets WHERE id = $1", [v.outlet.id]))!;
  const today = myNow().date;
  const starts = (await availability(outlet, v.service, today, v.business)).map((x) => x.start);
  if (starts.length < 3) return; // too late in the day for three free times
  const mk = async (startMin: number) => (await createBooking({ outlet, business: v.business, serviceId: v.service.id, date: today, startMin, customer: { name: "Walk", email: `w${startMin}@plan.test` }, source: "online" })).booking;
  const [a, b, c] = [await mk(starts[0]), await mk(starts[1]), await mk(starts[2])];
  assert.equal((await checkIn([outlet.id], `https://www.bookitlah.my/portal/checkin?code=${encodeURIComponent(a.qr_token)}`)).ok, true, "whole link from a camera");
  assert.equal((await checkIn([outlet.id], b.qr_token)).ok, true, "bare token from an older ticket");
  assert.equal((await checkIn([outlet.id], c.code.toLowerCase())).ok, true, "booking code typed by hand");
  assert.equal((await checkIn([outlet.id], a.code)).reason, "ALREADY");
  assert.equal((await checkIn(["someone-else"], `https://x.test/portal/checkin?code=${a.qr_token}`)).reason, "NOT_FOUND", "another venue cannot check it in");
});
