import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { q, q1 } from "../lib/db";
import { createBusiness, OrderGone } from "../lib/onboarding";
import { createOrder, orderByToken, orderNextUrl, orderPriceCents } from "../lib/orders";
import { settlePayment } from "../lib/payments";
import { isOperational, PLANS } from "../lib/plans";
import { myNow } from "../lib/util";

let n = 0;
const owner = async () => createUser({ name: "Owner", email: `pf${++n}@payfirst.test`, password: "Passw0rd!x" });

/** What opening the payment page records, without calling the gateway. */
async function startPay(order: any, cents = order.amount_cents) {
  const pay = (await q1<any>("INSERT INTO payments (plan_order_id, purpose, amount_cents, online, date) VALUES ($1,'order',$2,true,$3) RETURNING *", [order.id, cents, myNow().date]))!;
  await q("UPDATE plan_orders SET payment_id = $2 WHERE id = $1", [order.id, pay.id]);
  return pay;
}

test("the price of an order follows the package and how often it is paid", () => {
  assert.equal(orderPriceCents("starter", "monthly"), PLANS.starter.monthlyCents);
  assert.equal(orderPriceCents("pro", "yearly"), PLANS.pro.yearlyCents);
  assert.equal(orderPriceCents("multi", "yearly"), PLANS.multi.monthlyCents, "Multi-branch has no yearly price, so it is monthly");
});

test("pay first: the order is paid, then the account sets up an active business with a paid invoice", async () => {
  const order = await createOrder({ email: "Buyer@Payfirst.test", plan: "pro", cycle: "monthly" });
  assert.equal(order.email, "buyer@payfirst.test");
  assert.equal(order.status, "pending");
  assert.equal(order.amount_cents, 149_00);
  const pay = await startPay(order);

  // Before the money arrives, the order cannot be turned into a business.
  await assert.rejects(createBusiness(await owner(), { name: "Too Early", industry: "barber", orderToken: order.token }), OrderGone);
  assert.equal((await q("SELECT 1 FROM businesses WHERE name = 'Too Early'")).length, 0, "nothing is left behind");

  const res = await settlePayment(pay.id, "hp_1", "duitnow_qr");
  assert.ok((res as any).order);
  assert.equal((await orderByToken(order.token)).status, "paid");
  assert.equal(await settlePayment(pay.id, "hp_1", "duitnow_qr"), null, "a repeated notice settles nothing twice");
  const mail = await q<any>("SELECT * FROM messages WHERE kind = 'order_paid' AND recipient = $1", [order.email]);
  assert.equal(mail.length, 1, "the buyer is emailed their way back once");

  const user = await owner();
  const { business, outlet, invoice } = await createBusiness(user, { name: "Paid Barber", industry: "barber", plan: "starter", cycle: "yearly", orderToken: order.token });
  assert.equal(business.plan, "pro", "the paid order decides the package, not the form");
  assert.equal(business.billing_cycle, "monthly");
  assert.equal(business.status, "active");
  assert.ok(isOperational(business));
  assert.ok(new Date(business.current_period_end) > new Date());
  assert.equal(outlet.industry, "barber");
  assert.equal(invoice.status, "paid");
  assert.equal(invoice.total_cents, 149_00);
  assert.equal(invoice.period_start, myNow().date, "the paid period starts on the day the business is created");

  const p2 = (await q1<any>("SELECT * FROM payments WHERE id = $1", [pay.id]))!;
  assert.equal(p2.business_id, business.id);
  assert.equal(p2.sub_invoice_id, invoice.id);
  assert.equal(p2.purpose, "subscription", "it then reads as an ordinary subscription payment in Billing and receipts");
  const o2 = await orderByToken(order.token);
  assert.equal(o2.status, "claimed");
  assert.equal(o2.business_id, business.id);

  // One payment sets up one business.
  await assert.rejects(createBusiness(await owner(), { name: "Second Try", industry: "salon", orderToken: order.token }), OrderGone);
  assert.equal((await q("SELECT 1 FROM businesses WHERE name = 'Second Try'")).length, 0);
});

test("a yearly order sets up a yearly period", async () => {
  const order = await createOrder({ email: "year@payfirst.test", plan: "starter", cycle: "yearly" });
  assert.equal(order.amount_cents, 790_00);
  await settlePayment((await startPay(order)).id, "hp_2", "fpx");
  const { business, invoice } = await createBusiness(await owner(), { name: "Yearly Gym", industry: "gym", orderToken: order.token });
  assert.equal(business.billing_cycle, "yearly");
  const days = (new Date(invoice.period_end).getTime() - new Date(invoice.period_start).getTime()) / 86_400_000;
  assert.ok(days >= 364 && days <= 366, `a year, got ${days} days`);
});

test("a payment for the wrong amount does not mark the order paid", async () => {
  const order = await createOrder({ email: "short@payfirst.test", plan: "pro", cycle: "monthly" });
  const pay = await startPay(order, 79_00);
  const res = await settlePayment(pay.id, "hp_3", "card");
  assert.ok((res as any).mismatch);
  assert.equal((await orderByToken(order.token)).status, "pending");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [pay.id]))!.status, "refund_due");
  await assert.rejects(createBusiness(await owner(), { name: "Underpaid", industry: "spa", orderToken: order.token }), OrderGone);
});

test("after paying, a new email creates an account and a known email signs in", async () => {
  const order = await createOrder({ email: "next@payfirst.test", plan: "starter", cycle: "monthly" });
  assert.ok(orderNextUrl(order, false).startsWith("/auth/register?as=business&order="));
  assert.ok(orderNextUrl(order, true).startsWith("/auth/login?next="));
  assert.ok(decodeURIComponent(orderNextUrl(order, true)).includes(`/onboarding?order=${order.token}`));
  assert.equal(await orderByToken("nope"), null);
});
