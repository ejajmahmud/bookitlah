import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { availability, BookingError, createBooking } from "../lib/booking";
import { counterTakings } from "../lib/closing";
import { q, q1 } from "../lib/db";
import { setSetting } from "../lib/launch";
import { type Category, createBusiness } from "../lib/onboarding";
import { settlePayment } from "../lib/payments";
import { createOrder } from "../lib/pos";
import { addDays, myNow, seal, weekdayOf } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);
let n = 0;

async function venue(category: Category = "sports", gateway = false) {
  const tag = `wk${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@walkin.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Venue`, category, units: 2 });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  if (gateway) await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  const resources = await q<any>("SELECT * FROM resources WHERE outlet_id = $1 ORDER BY sort, name", [outlet.id]);
  return { user, business, outlet: (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]))!, service: (await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]))!, resources };
}

const code = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return "OK";
  } catch (e) {
    if (e instanceof BookingError) return e.code;
    throw e;
  }
};

test("a walk-in only court is hidden from online booking but staff can still book it", async () => {
  const v = await venue();
  const [a, b] = v.resources;
  await q("UPDATE resources SET online = false WHERE id = $1", [b.id]);
  const online = await availability(v.outlet, v.service, tomorrow, v.business);
  assert.ok(online.length > 0);
  assert.ok(online.every((s) => s.free.length === 1 && s.free[0] === a.id), "only the online court is offered");
  const counter = await availability(v.outlet, v.service, tomorrow, v.business, { counter: true });
  assert.ok(counter[0].free.includes(b.id), "the counter still sees it");
  const base = { outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "C", phone: "0123456789", email: "c@walkin.test" } };
  assert.equal(await code(() => createBooking({ ...base, source: "online", resourceId: b.id })), "NOT_FOUND", "a customer cannot name the walk-in court");
  await createBooking({ ...base, source: "online" });
  assert.equal(await code(() => createBooking({ ...base, source: "online" })), "SLOT_TAKEN", "the online court is full, and the walk-in court is not offered");
  const walkin = await createBooking({ ...base, source: "counter", customer: { name: "Walk-in" } });
  assert.equal(walkin.resource.id, b.id);
});

test("walk-in only hours cannot be booked online, and the counter can still use them", async () => {
  const v = await venue();
  await q("INSERT INTO walkin_windows (outlet_id, resource_id, days, start_min, end_min) VALUES ($1, NULL, $2, 600, 720)", [v.outlet.id, JSON.stringify([weekdayOf(tomorrow)])]);
  const online = await availability(v.outlet, v.service, tomorrow, v.business);
  assert.ok(online.every((s) => s.start >= 720), "10am to 12pm is not offered online");
  assert.ok(online.some((s) => s.start === 720));
  const base = { outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, customer: { name: "C", phone: "0123456789", email: "c@walkin.test" } };
  assert.equal(await code(() => createBooking({ ...base, startMin: 660, source: "online" })), "SLOT_TAKEN");
  assert.equal(await code(() => createBooking({ ...base, startMin: 660, source: "counter" })), "OK");
  assert.equal(await code(() => createBooking({ ...base, startMin: 720, source: "online" })), "OK");
  // A window on another weekday does not apply.
  const other = addDays(tomorrow, 1);
  assert.ok((await availability(v.outlet, v.service, other, v.business)).some((s) => s.start === 600));
});

test("a walk-in is entered once: the slot is locked, the sale is paid, and closing shows it", async () => {
  const v = await venue();
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "Walk-in" }, source: "counter" });
  const sale = await createOrder({ business: v.business, outlet: v.outlet, lines: [{ kind: "booking", id: booking.id, qty: 1 }], method: "cash", customer: { name: "Walk-in" } });
  const after = (await q1<any>("SELECT * FROM bookings WHERE id = $1", [booking.id]))!;
  assert.equal(after.paid_cents, after.price_cents);
  assert.equal(sale.order.total_cents, booking.price_cents);
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM commissions WHERE business_id = $1", [v.business.id]))!.c, 0, "counter sales carry no commission");
  const slot = (await availability(v.outlet, v.service, tomorrow, v.business)).find((s) => s.start === 600)!;
  assert.equal(slot.free.length, 1, "that court is no longer offered online at that time");
  const t = await counterTakings(v.outlet.id, myNow().date);
  assert.equal(t.cashCents, booking.price_cents);
  assert.equal(t.onlineCents, 0);
  assert.equal(t.dayCents, booking.price_cents);
  // Walk-ins who give no details share one customer record.
  const second = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 720, customer: { name: "Walk-in" }, source: "counter" });
  assert.equal(second.customer.id, sale.customer!.id);
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM customers WHERE business_id = $1", [v.business.id]))!.c, 1);
});

test("closing shows online payments apart from the till", async () => {
  const v = await venue("sports", true);
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "C", email: "c@walkin.test" }, source: "online" });
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [v.business.id, v.outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
  await settlePayment(pay.id, `p-${pay.id}`, "duitnow");
  const t = await counterTakings(v.outlet.id, myNow().date);
  assert.equal(t.cashCents, 0);
  assert.equal(t.totalCents, 0, "nothing was taken at the counter");
  assert.equal(t.onlineCents, booking.deposit_cents);
  assert.equal(t.dayCents, booking.deposit_cents);
});

test("the counter QR books today only, and its commission follows the HQ setting", async () => {
  const v = await venue("sports", true);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.service.id, customer: { name: "C", email: "c@walkin.test" } };
  assert.equal(await code(() => createBooking({ ...base, date: tomorrow, startMin: 600, source: "counter_qr" })), "INVALID");

  const fee = async (startMin: number) => {
    const { booking } = await createBooking({ ...base, date: tomorrow, startMin, source: "online" });
    await q("UPDATE bookings SET source = 'counter_qr' WHERE id = $1", [booking.id]);
    const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [v.business.id, v.outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
    await settlePayment(pay.id, `p-${pay.id}`, "duitnow");
    return { fee: (await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [pay.id]))!.fee_cents as number, amount: pay.amount_cents as number };
  };
  await setSetting("counter_qr_commission_pct", "");
  const standard = await fee(600);
  assert.equal(standard.fee, Math.round(standard.amount * 0.02), "with no rate set, standard terms apply");
  await setSetting("counter_qr_commission_pct", "0");
  assert.equal((await fee(720)).fee, 0);
  await setSetting("counter_qr_commission_pct", "");
});
