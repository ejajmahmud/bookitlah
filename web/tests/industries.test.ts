import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { changePlan, raiseInvoice } from "../lib/billing";
import { cancelBooking, createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { INDUSTRIES, industryOf } from "../lib/industries";
import { createBusiness } from "../lib/onboarding";
import { emailSubscriptionReceipt, settlePayment } from "../lib/payments";
import { isOperational, PLANS } from "../lib/plans";
import { collectRental, createRental, itemsFor, RentalError, rentalBoard, returnRental } from "../lib/rentals";
import { addDays, myNow } from "../lib/util";

let n = 0;
const owner = async () => createUser({ name: "Owner", email: `ind${++n}@industries.test`, password: "Passw0rd!x" });
const who = (i: number) => ({ name: `Customer ${i}`, phone: `01234567${String(i).padStart(2, "0")}`, email: `c${i}@industries.test` });
const day = (k: number) => addDays(myNow().date, k);

async function pay(inv: any) {
  // What starting a checkout records, without calling the gateway.
  return (await q1<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',$3,true,$4) RETURNING *", [inv.business_id, inv.id, inv.total_cents, myNow().date]))!;
}

test("every industry sets up an outlet with something to book and something to sell", async () => {
  for (const [id, ind] of Object.entries(INDUSTRIES)) {
    const { outlet } = await createBusiness(await owner(), { name: `${ind.label} Test`, industry: id, units: 2, mode: "trial" });
    assert.equal(outlet.industry, id);
    assert.equal(outlet.category, ind.group, `${id} sits in its group`);
    assert.equal(industryOf(outlet).label, ind.label);
    const res = await q<any>("SELECT kind FROM resources WHERE outlet_id = $1", [outlet.id]);
    const svc = await q<any>("SELECT * FROM services WHERE outlet_id = $1", [outlet.id]);
    assert.ok(res.length >= 2 && svc.length >= 2, `${id} has resources and services`);
    for (const s of svc) assert.ok(res.some((r) => r.kind === s.resource_kind), `${id}: "${s.name}" has somewhere to be booked`);
  }
});

test("an outlet made before industries existed still reads as its old type", () => {
  assert.equal(industryOf({ category: "barber", industry: "" }).label, "Barbershop");
  assert.equal(industryOf({ category: "sports" }).unit, "Court");
});

test("buying a package: unpaid until the first invoice is settled, then active with a receipt", async () => {
  const { business } = await createBusiness(await owner(), { name: "Buy Now Arena", industry: "sports_arena", plan: "pro", mode: "buy", cycle: "monthly" });
  assert.equal(business.status, "unpaid");
  assert.equal(business.trial_ends_at, null);
  assert.equal(isOperational(business), false, "nothing opens before payment");
  const inv = await raiseInvoice(business);
  assert.equal(inv.total_cents, PLANS.pro.monthlyCents);
  const p = await pay(inv);
  const out = await settlePayment(p.id, "hp_1", "duitnow");
  assert.ok(out && !(out as any).mismatch);
  const after = (await q1<any>("SELECT * FROM businesses WHERE id = $1", [business.id]))!;
  assert.equal(after.status, "active");
  assert.ok(isOperational(after));
  assert.ok(new Date(after.current_period_end).getTime() > Date.now() + 27 * 86_400_000, "paid for about a month");
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [inv.id]))!.status, "paid");
  await emailSubscriptionReceipt(inv.id);
  assert.equal(await settlePayment(p.id, "hp_1", "duitnow"), null, "a repeated notice settles nothing twice");
});

test("changing package at checkout re-prices the invoice, and an old payment link buys nothing", async () => {
  const { business } = await createBusiness(await owner(), { name: "Switch Salon", industry: "salon", plan: "starter", mode: "buy" });
  const inv = await raiseInvoice(business);
  const stale = await pay(inv);
  assert.equal(inv.total_cents, PLANS.starter.monthlyCents);
  await changePlan(business.id, "pro", "yearly");
  const now = (await q1<any>("SELECT * FROM sub_invoices WHERE id = $1", [inv.id]))!;
  assert.equal(now.total_cents, PLANS.pro.yearlyCents);
  assert.equal(now.plan, "pro");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE id = $1", [stale.id]))!.status, "failed");
  const out: any = await settlePayment(stale.id, "hp_old", "fpx");
  assert.ok(out.mismatch, "RM79 does not buy a RM1,490 year");
  assert.equal((await q1<any>("SELECT status FROM businesses WHERE id = $1", [business.id]))!.status, "unpaid");
  const good = await pay(now);
  await settlePayment(good.id, "hp_new", "fpx");
  const b = (await q1<any>("SELECT * FROM businesses WHERE id = $1", [business.id]))!;
  assert.equal(b.status, "active");
  assert.ok(new Date(b.current_period_end).getTime() > Date.now() + 360 * 86_400_000);
});

async function dressShop() {
  const user = await owner();
  const { business, outlet } = await createBusiness(user, { name: `Dress Shop ${n}`, industry: "dress_rental", units: 2, mode: "trial" });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  const services = await q<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort", [outlet.id]);
  const item = async (name: string, fee: number, deposit: number, days = 3) =>
    (await q1<any>("INSERT INTO rental_items (outlet_id, name, size, fee_cents, deposit_cents, days) VALUES ($1,$2,'M',$3,$4,$5) RETURNING *", [outlet.id, name, fee, deposit, days]))!;
  return { business, outlet: (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]))!, fitting: services.find((s) => s.kind === "session")!, collection: services.find((s) => s.kind === "collection")!, item };
}

test("a dress fitting is RM20 for the hour, for up to 3 people, in a fitting room", async () => {
  const v = await dressShop();
  assert.equal(v.fitting.price_cents, 20_00);
  assert.equal(v.fitting.duration_min, 60);
  assert.equal(v.fitting.max_pax, 3);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.fitting.id, date: day(2), source: "online" as const };
  const a = await createBooking({ ...base, startMin: 600, customer: who(1), pax: 3 });
  assert.equal(a.booking.price_cents, 20_00, "one price for the group, not per person");
  assert.equal(a.booking.pax, 3);
  assert.equal(a.resource.kind, "fitting room");
  const b = await createBooking({ ...base, startMin: 600, customer: who(2), pax: 9 });
  assert.equal(b.booking.pax, 3, "no more than 3 people");
  assert.notEqual(b.resource.id, a.resource.id, "the second fitting room");
  await assert.rejects(createBooking({ ...base, startMin: 600, customer: who(3) }), /SLOT_TAKEN/, "both fitting rooms are taken");
});

test("a dress collection reserves the dress for its dates and books the pick-up time", async () => {
  const v = await dressShop();
  const gown = await v.item("Ivory Gown", 350_00, 200_00, 3);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.collection.id, source: "online" as const };
  const a = await createRental({ ...base, itemId: gown.id, date: day(5), startMin: 660, customer: who(4) });
  assert.equal(a.rental.return_date, day(8), "three days, collection to return");
  assert.equal(a.booking.price_cents, 350_00, "the appointment carries the rental fee");
  assert.equal(a.rental.deposit_status, "due");
  assert.equal((await q1<any>("SELECT kind FROM resources WHERE id = $1", [a.booking.resource_id]))!.kind, "counter", "collection is at the counter, not in a fitting room");

  const clash = async (d: number) => {
    try {
      await createRental({ ...base, itemId: gown.id, date: day(d), startMin: 720, customer: who(5) });
      return "OK";
    } catch (e) {
      if (e instanceof RentalError) return e.code;
      throw e;
    }
  };
  assert.equal(await clash(7), "ITEM_BUSY", "still out");
  assert.equal(await clash(3), "ITEM_BUSY", "would not be back in time");
  assert.equal(await clash(9), "ITEM_BUSY", "the day after it returns is for cleaning");
  assert.equal((await itemsFor(v.outlet.id, day(7))).find((i) => i.id === gown.id)!.free, false);
  assert.equal((await itemsFor(v.outlet.id, day(7))).find((i) => i.id === gown.id)!.free_from, day(10));
  assert.equal(await clash(10), "OK", "free again after the cleaning day");
  assert.equal((await q<any>("SELECT 1 FROM rentals WHERE item_id = $1 AND booking_id IS NULL", [gown.id])).length, 0, "a refused rental leaves nothing behind");
});

test("a second dress is not held by the first, and a full collection counter refuses without holding the dress", async () => {
  const v = await dressShop();
  const a = await v.item("Dress A", 100_00, 0);
  const b = await v.item("Dress B", 120_00, 0);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.collection.id, source: "online" as const, date: day(4), startMin: 600 };
  await createRental({ ...base, itemId: a.id, customer: who(6) });
  await assert.rejects(createRental({ ...base, itemId: b.id, customer: who(7) }), /SLOT_TAKEN/, "one counter, one collection at a time");
  assert.equal((await q<any>("SELECT 1 FROM rentals WHERE item_id = $1", [b.id])).length, 0, "Dress B is not left reserved");
  const ok = await createRental({ ...base, startMin: 630, itemId: b.id, customer: who(7) });
  assert.equal(ok.booking.price_cents, 120_00);
});

test("cancelling the collection frees the dress, and collected then returned closes the rental", async () => {
  const v = await dressShop();
  const gown = await v.item("Emerald Dress", 180_00, 100_00, 2);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.collection.id, source: "online" as const, itemId: gown.id };
  const first = await createRental({ ...base, date: day(3), startMin: 600, customer: who(8) });
  await cancelBooking(first.booking.id);
  const second = await createRental({ ...base, date: day(3), startMin: 600, customer: who(9) });
  let board = await rentalBoard(v.outlet.id);
  assert.equal(board.upcoming.length, 1);
  assert.equal(board.upcoming[0].id, second.rental.id);
  assert.equal((await q1<any>("SELECT status FROM rentals WHERE id = $1", [first.rental.id]))!.status, "cancelled");

  assert.equal(await returnRental(second.rental.id, v.outlet.id, false), null, "it cannot come back before it goes out");
  const out = await collectRental(second.rental.id, v.outlet.id);
  assert.equal(out.status, "collected");
  assert.equal(out.deposit_status, "held");
  assert.equal((await q1<any>("SELECT status FROM bookings WHERE id = $1", [second.booking.id]))!.status, "checked_in");
  assert.equal(await collectRental(second.rental.id, v.outlet.id), null, "collected once");
  board = await rentalBoard(v.outlet.id);
  assert.equal(board.out.length, 1);
  const back = await returnRental(second.rental.id, v.outlet.id, true, "Hem torn");
  assert.equal(back.status, "returned");
  assert.equal(back.deposit_status, "kept");
  assert.equal((await itemsFor(v.outlet.id, day(3))).find((i) => i.id === gown.id)!.free, true, "back in store");
});

test("staff can set a longer return date, and a customer cannot", async () => {
  const v = await dressShop();
  const gown = await v.item("Long Hire", 90_00, 0, 3);
  const base = { outlet: v.outlet, business: v.business, serviceId: v.collection.id, itemId: gown.id, startMin: 600 };
  const online = await createRental({ ...base, date: day(2), source: "online", returnDate: day(20), customer: who(10) });
  assert.equal(online.rental.return_date, day(5));
  const counter = await createRental({ ...base, date: day(12), source: "counter", returnDate: day(19), customer: who(11) });
  assert.equal(counter.rental.return_date, day(19));
  await assert.rejects(createRental({ ...base, date: day(25), source: "counter", returnDate: day(25), customer: who(12) }), /DATES/);
});
