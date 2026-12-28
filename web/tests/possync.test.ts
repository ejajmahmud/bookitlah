import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { cancelBooking, createBooking } from "../lib/booking";
import { counterTakings } from "../lib/closing";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { posDay, PosSyncError, posTakePayment, syncPos } from "../lib/possync";
import { addDays, myNow } from "../lib/util";

const day = addDays(myNow().date, 1);
let n = 0;

async function venue() {
  const tag = `ps${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@pos.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Venue`, category: "sports", units: 2 });
  await q("INSERT INTO pos_connections (business_id, provider, status, store_code, connected_at) VALUES ($1,'zeoniq','connected','T-01',now())", [business.id]);
  const service = (await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]))!;
  const book = (startMin: number) => createBooking({ outlet, business, serviceId: service.id, date: day, startMin, customer: { name: "Walk-in" }, source: "counter" });
  const orders = () => q<any>("SELECT * FROM pos_orders WHERE business_id = $1 ORDER BY created_at", [business.id]);
  return { business, outlet, book, orders };
}

test("a booking reaches the POS once, and a payment taken in the POS marks it paid", async () => {
  const v = await venue();
  const { booking } = await v.book(600);
  await syncPos(v.business.id);
  await syncPos(v.business.id);
  let rows = await v.orders();
  assert.equal(rows.length, 1, "a second sync does not create a second order");
  assert.equal(rows[0].state, "open");
  assert.equal(rows[0].ref, booking.code);
  assert.equal(rows[0].amount_cents, booking.price_cents);
  assert.ok(rows[0].pos_no && rows[0].item_code);
  const done = await posTakePayment(v.business.id, rows[0].id, "cash");
  assert.equal(done.paidCents, booking.price_cents);
  const after = (await q1<any>("SELECT * FROM bookings WHERE id = $1", [booking.id]))!;
  assert.equal(after.paid_cents, after.price_cents);
  await assert.rejects(() => posTakePayment(v.business.id, rows[0].id, "cash"), PosSyncError, "an order cannot be paid twice");
  const pays = await q<any>("SELECT * FROM payments WHERE booking_id = $1 AND status = 'paid'", [booking.id]);
  assert.equal(pays.length, 1);
  const tally = await posDay(v.business.id, day, "BookItLah Online");
  assert.equal(tally.totalCents, booking.price_cents);
  assert.equal(tally.drawerCents, booking.price_cents);
  await syncPos(v.business.id);
  rows = await v.orders();
  assert.equal(rows[0].state, "paid");
  assert.equal(rows[0].tender, "Cash");
});

test("while the POS is offline bookings wait, then are sent once; a cancelled booking is voided", async () => {
  const v = await venue();
  await q("UPDATE pos_connections SET offline = true WHERE business_id = $1", [v.business.id]);
  const { booking } = await v.book(660);
  await syncPos(v.business.id);
  assert.equal((await v.orders())[0].state, "queued");
  await q("UPDATE pos_connections SET offline = false WHERE business_id = $1", [v.business.id]);
  await syncPos(v.business.id);
  let rows = await v.orders();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].state, "open");
  await cancelBooking(booking.id);
  await syncPos(v.business.id);
  rows = await v.orders();
  assert.equal(rows[0].state, "void");
  await assert.rejects(() => posTakePayment(v.business.id, rows[0].id, "card"), PosSyncError);
});

test("nothing is sent without a connection, or while it is paused", async () => {
  const v = await venue();
  await q("UPDATE pos_connections SET paused = true WHERE business_id = $1", [v.business.id]);
  await v.book(720);
  await syncPos(v.business.id);
  assert.equal((await v.orders()).length, 0);
  await q("DELETE FROM pos_connections WHERE business_id = $1", [v.business.id]);
  assert.equal(await syncPos(v.business.id), null);
  assert.equal((await counterTakings(v.outlet.id, day)).cashCents, 0);
});
