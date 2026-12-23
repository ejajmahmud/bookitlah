import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLogin, createUser, upsertOAuthUser } from "../lib/accounts";
import { changePlan, dropPlanFees, periodEnd, raiseInvoice, runBilling } from "../lib/billing";
import { BookingError, cancelBooking, createBooking, rescheduleBooking, upsertCustomer } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { safeWebhookUrl } from "../lib/events";
import { enrolLaunch, exitLaunchEarly } from "../lib/launch";
import { createBusiness } from "../lib/onboarding";
import { settlePayment } from "../lib/payments";
import { addDays, myNow, seal } from "../lib/util";

const day = addDays(myNow().date, 3);
let n = 0;

async function setup(plan = "pro") {
  const tag = `r${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@review.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Courts`, category: "sports", units: 2, plan });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

const biz = (id: string) => q1<any>("SELECT * FROM businesses WHERE id = $1", [id]);

async function subPayment(businessId: string, invoiceId: string, cents: number) {
  return (await q<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',$3,true,$4) RETURNING *", [businessId, invoiceId, cents, myNow().date]))[0];
}

test("a checkout link made before a plan change cannot pay for the new plan", async () => {
  const v = await setup("starter");
  await q("UPDATE businesses SET trial_ends_at = now() - interval '1 hour' WHERE id = $1", [v.business.id]);
  await runBilling();
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [v.business.id]);
  assert.equal(inv.total_cents, 7900);
  const stale = await subPayment(v.business.id, inv.id, 7900); // the owner opened checkout for RM79
  await changePlan(v.business.id, "pro", "yearly"); // then switched to Pro yearly without paying
  const now = await q1<any>("SELECT * FROM sub_invoices WHERE id = $1", [inv.id]);
  assert.equal(now.total_cents, 149000, "the open invoice follows the new plan");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [stale.id])).status, "failed", "the old link is retired");
  await settlePayment(stale.id, "p", "fpx"); // HitPay still reports the RM79 as paid
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [inv.id])).status, "due", "RM79 does not settle a RM1,490 invoice");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [stale.id])).status, "refund_due", "the money is flagged to be returned");
  assert.notEqual((await biz(v.business.id)).status, "active");
  const right = await subPayment(v.business.id, inv.id, 149000);
  await settlePayment(right.id);
  assert.equal((await biz(v.business.id)).status, "active");
});

test("a voided invoice cannot be paid back to life", async () => {
  const v = await setup("starter");
  const inv = await raiseInvoice(await biz(v.business.id));
  const pay = await subPayment(v.business.id, inv.id, inv.total_cents);
  await q("UPDATE payments SET status = 'pending' WHERE id = $1", [pay.id]);
  await q("UPDATE sub_invoices SET status = 'void' WHERE id = $1", [inv.id]);
  await settlePayment(pay.id);
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [inv.id])).status, "void");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [pay.id])).status, "refund_due");
});

test("moving up mid-period is invoiced for the time left; moving down waits for renewal", async () => {
  const v = await setup("starter");
  await q("UPDATE businesses SET status = 'active', billing_cycle = 'monthly', trial_ends_at = NULL, current_period_end = now() + interval '15 days' WHERE id = $1", [v.business.id]);
  assert.equal(await changePlan(v.business.id, "pro", "monthly"), "upgrade_invoiced");
  let b = await biz(v.business.id);
  assert.equal(b.plan, "pro", "the upgrade applies at once");
  assert.equal(b.status, "past_due");
  const up = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND plan = 'upgrade'", [v.business.id]);
  assert.equal(up.total_cents, Math.round(((14900 - 7900) * 15) / 30), "half a month of the RM70 difference");
  const end = new Date(b.current_period_end).getTime();
  await settlePayment((await subPayment(v.business.id, up.id, up.total_cents)).id);
  b = await biz(v.business.id);
  assert.equal(b.status, "active");
  assert.ok(Math.abs(new Date(b.current_period_end).getTime() - end) < 86_400_000, "paying the difference does not extend the period");

  assert.equal(await changePlan(v.business.id, "starter", "monthly"), "next_period");
  b = await biz(v.business.id);
  assert.equal(b.plan, "pro", "they keep what they paid for until renewal");
  assert.equal(b.pending_plan, "starter");
  await q("UPDATE businesses SET current_period_end = now() - interval '1 hour' WHERE id = $1", [v.business.id]);
  await runBilling();
  b = await biz(v.business.id);
  assert.equal(b.plan, "starter");
  assert.equal(b.pending_plan, null);
  assert.equal((await q1<any>("SELECT plan_cents FROM sub_invoices WHERE business_id = $1 AND status = 'due'", [v.business.id])).plan_cents, 7900);
});

test("cancelling never wipes an early exit fee or commission already earned", async () => {
  const v = await setup("starter");
  await q("UPDATE users SET email_verified_at = now() WHERE id = $1", [v.user.id]);
  await enrolLaunch({ businessId: v.business.id, category: "sports", signerName: "Owner", signerEmail: v.user.email, userId: v.user.id, ip: "", override: true });
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date, purpose, paid_at) VALUES ($1,$2,10000,true,'paid',$3,'booking',now()) RETURNING id", [v.business.id, v.outlet.id, myNow().date]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,10000,500)", [v.business.id, v.outlet.id, pay.id, myNow().month]);
  const out = (await exitLaunchEarly(v.business.id))!;
  assert.equal(out.invoice.total_cents, 12 * 14900 + 500);
  await dropPlanFees(v.business.id); // what a second "cancel" now does
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE id = $1", [out.invoice.id]);
  assert.equal(inv.status, "due");
  assert.equal(inv.total_cents, 12 * 14900 + 500, "the exit invoice is untouched");

  const paid = await setup("pro");
  await q("UPDATE businesses SET trial_ends_at = now() - interval '1 hour' WHERE id = $1", [paid.business.id]);
  const lastMonth = addDays(`${myNow().month}-01`, -1).slice(0, 7);
  const p2 = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date, purpose) VALUES ($1,$2,4000,true,'paid',$3,'booking') RETURNING id", [paid.business.id, paid.outlet.id, `${lastMonth}-10`]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,4000,80)", [paid.business.id, paid.outlet.id, p2.id, lastMonth]);
  await runBilling();
  await dropPlanFees(paid.business.id);
  const left = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [paid.business.id]);
  assert.equal(left.status, "due");
  assert.equal(left.plan_cents, 0, "the subscription fee is dropped");
  assert.equal(left.total_cents, 80, "the commission is still owed");
});

test("billing periods clamp to the end of the month", () => {
  assert.equal(periodEnd("2027-01-31", "monthly"), "2027-02-28");
  assert.equal(periodEnd("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(periodEnd("2026-12-15", "monthly"), "2027-01-15");
  assert.equal(periodEnd("2026-12-31", "monthly"), "2027-01-31");
  assert.equal(periodEnd("2028-02-29", "yearly"), "2029-02-28");
});

test("booking with someone else's phone number cannot rewrite or take over their customer record", async () => {
  const v = await setup();
  const db = { query: q };
  const victim = await upsertCustomer(db, v.business.id, { name: "Real Person", phone: "0121112222", email: "real@review.test" }, true);
  const attacker = await createUser({ name: "Att", email: "att@review.test", password: "Passw0rd!x" });
  const got = await upsertCustomer(db, v.business.id, { name: "Hacker", phone: "0121112222", email: "att@review.test", userId: attacker.id });
  assert.notEqual(got.id, victim.id, "a different email gets its own record");
  const still = await q1<any>("SELECT * FROM customers WHERE id = $1", [victim.id]);
  assert.equal(still.name, "Real Person");
  assert.equal(still.email, "real@review.test");
  assert.equal(still.user_id, null);
  // the real person booking again with the same phone and email is recognised, and may link their own account
  const real = await createUser({ name: "Real", email: "real@review.test", password: "Passw0rd!x" });
  const again = await upsertCustomer(db, v.business.id, { name: "Someone Else", phone: "0121112222", email: "real@review.test", userId: real.id });
  assert.equal(again.id, victim.id);
  assert.equal(again.name, "Real Person", "a public booking does not rename them");
  assert.equal(again.user_id, real.id);
  // staff at the counter may correct details
  const fixed = await upsertCustomer(db, v.business.id, { name: "Real P. Person", phone: "0121112222" }, true);
  assert.equal(fixed.id, victim.id);
  assert.equal(fixed.name, "Real P. Person");
});

test("an unconfirmed account loses its password when the real owner arrives through Google", async () => {
  await createUser({ name: "Squatter", email: "victim@review.test", password: "Attack3rPass" });
  assert.ok(await checkLogin("victim@review.test", "Attack3rPass"));
  const linked = await upsertOAuthUser("victim@review.test", "Victim");
  assert.equal(await checkLogin("victim@review.test", "Attack3rPass"), null, "the squatter's password no longer works");
  const row = await q1<any>("SELECT * FROM users WHERE id = $1", [linked.id]);
  assert.equal(row.password_hash, null);
  assert.ok(row.email_verified_at);
  assert.ok(row.password_changed_at, "sessions opened with the old password end");
  // a confirmed account keeps its password when its owner also uses Google
  const mine = await createUser({ name: "Me", email: "me@review.test", password: "MyOwnPass1", verified: true });
  await upsertOAuthUser("me@review.test", "Me");
  assert.ok(await checkLogin("me@review.test", "MyOwnPass1"));
  assert.ok(mine.id);
});

test("customers can only start on the venue's slot times; the counter may use any quarter hour", async () => {
  const v = await setup();
  const base = { outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, customer: { name: "G" } };
  await assert.rejects(createBooking({ ...base, startMin: 615, source: "online" }), (e: any) => e instanceof BookingError && e.code === "INVALID");
  assert.ok(await createBooking({ ...base, startMin: 600, source: "online" }));
  assert.ok(await createBooking({ ...base, startMin: 675, source: "counter" }));
});

test("a customer cannot move a booking onto a time that costs more", async () => {
  const v = await setup("pro");
  await q("INSERT INTO price_rules (outlet_id, name, days, start_min, end_min, adjust_pct) VALUES ($1,'Peak','[0,1,2,3,4,5,6]',1080,1320,50)", [v.outlet.id]);
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, startMin: 600, customer: { name: "M" }, source: "online" });
  assert.equal(booking.price_cents, 8000);
  await assert.rejects(rescheduleBooking({ bookingId: booking.id, outlet: v.outlet, date: day, startMin: 1140, byCustomer: true }), (e: any) => e.code === "PROMO");
  assert.equal((await q1<any>("SELECT start_min FROM bookings WHERE id = $1", [booking.id])).start_min, 600);
  assert.ok(await rescheduleBooking({ bookingId: booking.id, outlet: v.outlet, date: day, startMin: 720, byCustomer: true }), "same price is fine");
  assert.ok(await rescheduleBooking({ bookingId: booking.id, outlet: v.outlet, date: day, startMin: 1140 }), "staff may move it anywhere");
  await assert.rejects(rescheduleBooking({ bookingId: booking.id, outlet: v.outlet, date: day, startMin: 780, byCustomer: true, maxMoves: 2 }), (e: any) => e.code === "TOO_LATE", "third move is refused under the lock");
});

test("a payment that arrives after the booking was cancelled is returned, not used to revive it", async () => {
  const v = await setup();
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [v.outlet.id, seal("k"), seal("s")]);
  const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [v.outlet.id]);
  const { booking } = await createBooking({ outlet, business: v.business, serviceId: v.service.id, date: day, startMin: 840, customer: { name: "L", email: "l@review.test" }, source: "online" });
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [v.business.id, outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
  await cancelBooking(booking.id);
  await settlePayment(pay.id, "", "fpx");
  assert.equal((await q1<any>("SELECT status FROM bookings WHERE id = $1", [booking.id])).status, "cancelled");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [pay.id])).status, "refund_due");
  assert.equal((await q("SELECT 1 FROM commissions WHERE payment_id = $1", [pay.id])).length, 0);
});

test("webhook addresses must be public https", async () => {
  for (const bad of ["http://example.com/hook", "https://localhost/x", "https://127.0.0.1/x", "https://10.0.0.5/x", "https://172.17.0.1/x", "https://192.168.1.6/x", "https://169.254.169.254/latest", "https://100.64.0.1/x", "https://[::1]/x", "https://user:pw@8.8.8.8/x", "https://intranet/x", "not a url"]) {
    assert.equal(await safeWebhookUrl(bad), false, bad);
  }
  assert.equal(await safeWebhookUrl("https://8.8.8.8/hook"), true);
});
