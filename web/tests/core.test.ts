import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLogin, consumeToken, createUser, issueToken, setPassword } from "../lib/accounts";
import { raiseInvoice, runBilling } from "../lib/billing";
import { addClosure, availability, BookingError, cancelBooking, checkIn, createBooking, releaseExpiredHolds } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { settlePayment, verifyHitpaySignature } from "../lib/payments";
import { hasFeature, outletLimit, planPriceCents, staffLimit } from "../lib/plans";
import { addDays, hmacHex, myNow, seal, unseal } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);

async function setup(name: string, plan = "pro") {
  const user = await createUser({ name: "Owner", email: `${name}@example.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

test("passwords are hashed and accounts lock after repeated failures", async () => {
  await createUser({ name: "A", email: "lock@example.test", password: "Passw0rd!x" });
  const row = await q1<any>("SELECT password_hash FROM users WHERE email = 'lock@example.test'");
  assert.ok(row.password_hash.startsWith("scrypt$"));
  assert.ok(await checkLogin("LOCK@example.test", "Passw0rd!x"));
  for (let i = 0; i < 8; i++) assert.equal(await checkLogin("lock@example.test", "wrong"), null);
  assert.equal(await checkLogin("lock@example.test", "Passw0rd!x"), null, "locked after 8 failures");
});

test("reset tokens work once and seeded HQ admins have no password", async () => {
  const hq = await q1<any>("SELECT * FROM users WHERE email = 'support@zylax.com.my'");
  assert.equal(hq.is_hq, true);
  assert.equal(hq.password_hash, null);
  assert.equal(await checkLogin("support@zylax.com.my", "Zylax@Support2026!"), null);
  const token = await issueToken(hq.id, "reset", 60);
  assert.equal(await consumeToken("nope", "reset"), null);
  assert.equal(await consumeToken(token, "reset"), hq.id);
  assert.equal(await consumeToken(token, "reset"), null);
  await setPassword(hq.id, "N3w!password");
  assert.ok(await checkLogin("support@zylax.com.my", "N3w!password"));
});

test("a slot cannot be sold twice, online or at the counter", async () => {
  const { business, outlet, service } = await setup("double");
  const base = { outlet, business, serviceId: service.id, date: tomorrow, startMin: 600, customer: { name: "Ali", phone: "0123456789" } };
  const a = await createBooking({ ...base, source: "online" });
  const b = await createBooking({ ...base, source: "counter" });
  assert.notEqual(a.resource.id, b.resource.id, "second booking takes the other court");
  await assert.rejects(createBooking({ ...base, source: "online" }), (e: any) => e instanceof BookingError && e.code === "SLOT_TAKEN");
  // overlapping start on a specific court is refused too
  await assert.rejects(createBooking({ ...base, startMin: 630, resourceId: a.resource.id, source: "counter" }), (e: any) => e.code === "SLOT_TAKEN");
  const slots = await availability(outlet, service, tomorrow, business);
  assert.ok(!slots.some((s) => s.start === 600));
  assert.ok(slots.some((s) => s.start === 660));
  // one customer record, phone normalised
  const customers = await q("SELECT * FROM customers WHERE business_id = $1", [business.id]);
  assert.equal(customers.length, 1);
  assert.equal(customers[0].phone, "60123456789");
});

test("racing requests for the last free court produce exactly one booking", async () => {
  const { business, outlet, service } = await setup("race");
  await q("UPDATE resources SET active = false WHERE outlet_id = $1 AND sort = 2", [outlet.id]);
  const attempt = (n: number) => createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 720, customer: { name: `C${n}`, phone: `01200000${n}0` }, source: "online" }).then(() => "ok", (e) => e.code);
  const results = await Promise.all([1, 2, 3, 4, 5].map(attempt));
  assert.equal(results.filter((r) => r === "ok").length, 1);
  assert.equal(results.filter((r) => r === "SLOT_TAKEN").length, 4);
});

test("closed hours, closures and cancellations", async () => {
  const { business, outlet, service } = await setup("closed");
  await assert.rejects(createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 300, customer: { name: "X" }, source: "online" }), (e: any) => e.code === "CLOSED");
  const res = await q<any>("SELECT * FROM resources WHERE outlet_id = $1 ORDER BY sort", [outlet.id]);
  await addClosure(outlet.id, { resourceId: res[0].id, date: tomorrow, startMin: 600, endMin: 720, reason: "Maintenance" });
  await addClosure(outlet.id, { resourceId: res[1].id, date: tomorrow, startMin: 600, endMin: 720, reason: "Maintenance" });
  assert.ok(!(await availability(outlet, service, tomorrow, business)).some((s) => s.start < 720));
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 720, customer: { name: "Y" }, source: "counter" });
  await assert.rejects(addClosure(outlet.id, { resourceId: booking.resource_id, date: tomorrow, startMin: 720, endMin: 780, reason: "x" }), (e: any) => e.code === "SLOT_TAKEN");
  await cancelBooking(booking.id);
  assert.equal((await availability(outlet, service, tomorrow, business)).find((s) => s.start === 720)?.free.length, 2);
});

test("unpaid holds expire and free the slot", async () => {
  const { business, outlet, service } = await setup("hold");
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  const { booking } = await createBooking({ outlet: live, business, serviceId: service.id, date: tomorrow, startMin: 900, customer: { name: "H", email: "h@example.test" }, source: "online" });
  assert.equal(booking.status, "pending");
  assert.equal(booking.deposit_cents, 40_00, "50% of RM80");
  await q("UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1", [booking.id]);
  assert.equal(await releaseExpiredHolds(), 1);
  assert.equal((await q1<any>("SELECT status FROM bookings WHERE id = $1", [booking.id])).status, "expired");
  assert.equal((await q("SELECT 1 FROM booking_slots WHERE booking_id = $1", [booking.id])).length, 0);
});

test("payment confirms the booking once, issues an invoice and charges 2% capped at RM100 per outlet per month", async () => {
  const { business, outlet, service } = await setup("pay");
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3, deposit_value = 100 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  await q("UPDATE services SET price_cents = 300000 WHERE id = $1", [service.id]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  const svc = await q1<any>("SELECT * FROM services WHERE id = $1", [service.id]);
  const fees: number[] = [];
  for (let i = 0; i < 3; i++) {
    const { booking } = await createBooking({ outlet: live, business, serviceId: svc.id, date: tomorrow, startMin: 600 + i * 60, customer: { name: "P", email: "p@example.test" }, source: "online" });
    const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [business.id, outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
    assert.ok(await settlePayment(pay.id, "pay_1", "fpx"));
    assert.equal(await settlePayment(pay.id, "pay_1", "fpx"), null, "second webhook is ignored");
    const b = await q1<any>("SELECT * FROM bookings WHERE id = $1", [booking.id]);
    assert.equal(b.status, "confirmed");
    assert.equal(b.paid_cents, 300000);
    fees.push((await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [pay.id])).fee_cents);
  }
  assert.deepEqual(fees, [6000, 4000, 0], "RM60 + RM40 reaches the RM100 cap, then nothing more");
  assert.equal((await q("SELECT 1 FROM invoices WHERE business_id = $1", [business.id])).length, 3);
});

test("check-in works once, on the day, for this outlet only", async () => {
  const { business, outlet, service } = await setup("checkin");
  const other = await setup("other");
  const now = myNow();
  const start = Math.min(1320 - 60, Math.ceil((now.minutes + 1) / 60) * 60);
  if (start <= now.minutes || start < 600) return; // outside opening hours right now
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: now.date, startMin: start, customer: { name: "Q" }, source: "counter" });
  assert.equal((await checkIn([other.outlet.id], booking.qr_token)).ok, false, "another tenant cannot scan it");
  assert.equal((await checkIn([outlet.id], booking.code.toLowerCase())).ok, true);
  assert.equal((await checkIn([outlet.id], booking.qr_token)).reason, "ALREADY");
});

test("plans match the published packages", async () => {
  const biz = (plan: string, extra = {}) => ({ plan, status: "active", trial_ends_at: null, billing_cycle: "monthly", ...extra });
  assert.equal(planPriceCents(biz("starter")), 7900);
  assert.equal(planPriceCents(biz("starter", { billing_cycle: "yearly" })), 79000);
  assert.equal(planPriceCents(biz("pro")), 14900);
  assert.equal(planPriceCents(biz("pro", { billing_cycle: "yearly" })), 149000);
  assert.equal(planPriceCents(biz("multi")), 29900);
  assert.equal(staffLimit(biz("starter")), 5);
  assert.equal(staffLimit(biz("pro")), null);
  assert.equal(outletLimit(biz("multi", { extra_outlets: 3 })), 5);
  assert.equal(outletLimit(biz("pro", { extra_outlets: 3 })), 1);
  for (const f of ["ai", "whatsapp", "boss_whatsapp", "peak_pricing", "staff_commissions"] as const) {
    assert.equal(hasFeature(biz("starter"), f), false);
    assert.equal(hasFeature(biz("pro"), f), true);
  }
  assert.equal(hasFeature(biz("pro"), "multi_outlet"), false);
  assert.equal(hasFeature(biz("multi"), "api"), true);
});

test("billing: trial end raises an invoice with unbilled commission, non-payment suspends, payment reactivates", async () => {
  const { business, outlet } = await setup("bill", "starter");
  const lastMonth = addDays(`${myNow().month}-01`, -1).slice(0, 7);
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date) VALUES ($1,$2,4000,true,'paid',$3) RETURNING id", [business.id, outlet.id, `${lastMonth}-15`]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,4000,80)", [business.id, outlet.id, pay.id, lastMonth]);
  await q("UPDATE businesses SET trial_ends_at = now() - interval '1 hour' WHERE id = $1", [business.id]);
  await runBilling();
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [business.id]);
  assert.equal(inv.plan_cents, 7900);
  assert.equal(inv.commission_cents, 80, "RM0.80 on a RM40 online booking");
  assert.equal(inv.total_cents, 7980);
  assert.equal((await q1<any>("SELECT status FROM businesses WHERE id = $1", [business.id])).status, "past_due");
  assert.equal((await raiseInvoice(business)).id, inv.id, "no duplicate open invoice");
  await q("UPDATE sub_invoices SET due_date = $2 WHERE id = $1", [inv.id, addDays(myNow().date, -1)]);
  await runBilling();
  assert.equal((await q1<any>("SELECT status FROM businesses WHERE id = $1", [business.id])).status, "suspended");
  const sp = (await q<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',7980,true,$3) RETURNING id", [business.id, inv.id, myNow().date]))[0];
  await settlePayment(sp.id);
  assert.equal((await q1<any>("SELECT status FROM businesses WHERE id = $1", [business.id])).status, "active");
});

test("gateway secrets are sealed and HitPay signatures are verified", () => {
  const sealed = seal("live_key_123");
  assert.ok(!sealed.includes("live_key_123"));
  assert.equal(unseal(sealed), "live_key_123");
  assert.equal(unseal("garbage"), null);
  const p = new URLSearchParams({ status: "completed", amount: "40.00", reference_number: "abc" });
  p.set("hmac", hmacHex("salt", "amount40.00reference_numberabcstatuscompleted"));
  assert.equal(verifyHitpaySignature(p, "salt"), true);
  assert.equal(verifyHitpaySignature(p, "other"), false);
});
