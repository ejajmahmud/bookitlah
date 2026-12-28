import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { canCustomerCancel, createBooking } from "../lib/booking";
import { counterTakings } from "../lib/closing";
import { q, q1 } from "../lib/db";
import { cancelGroupEvent, createGroupEvent, depositOf, GroupEventError, issueEventInvoice, loadEvent, payGroupEvent } from "../lib/groupevents";
import { createBusiness } from "../lib/onboarding";
import { createOrder, PosError } from "../lib/pos";
import { posDay, PosSyncError, posTakePayment, syncPos } from "../lib/possync";
import { addDays, myNow } from "../lib/util";

const today = myNow().date;
const far = addDays(today, 120);
let n = 0;

/** How many courts of the outlet are held at one start time on the event date. */
async function held(outletId: string, startMin: number) {
  return (await q1<any>("SELECT COUNT(*)::int AS c FROM booking_slots s JOIN resources r ON r.id = s.resource_id WHERE r.outlet_id = $1 AND s.date = $2 AND s.slot_min = $3", [outletId, far, startMin]))!.c;
}

async function venue(pos = false) {
  const tag = `ge${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@events.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Venue`, category: "sports", units: 2 });
  if (pos) await q("INSERT INTO pos_connections (business_id, provider, status, store_code, connected_at) VALUES ($1,'zeoniq','connected','T-01',now())", [business.id]);
  const service = (await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]))!;
  const make = (over: Record<string, unknown> = {}) =>
    createGroupEvent({
      business,
      outlet,
      kind: "corporate",
      title: "Acme team day",
      contact: { name: "Aina", phone: "0123456789", email: `${tag}@acme.test` },
      pax: 20,
      sessions: [
        { serviceId: service.id, date: far, startMin: 600, units: 2, priceCents: 10000 },
        { serviceId: service.id, date: far, startMin: 720, priceCents: 10000 },
      ],
      extras: [{ name: "Catering", qty: 20, cents: 1000 }],
      depositType: "percent",
      depositValue: 50,
      ...over,
    } as any);
  return { business, outlet, service, make };
}

test("deposit is a share of the total, a fixed sum, or nothing, and never more than the total", () => {
  assert.equal(depositOf(50000, "percent", 50), 25000);
  assert.equal(depositOf(33333, "percent", 30), 10000);
  assert.equal(depositOf(50000, "fixed", 30000), 30000);
  assert.equal(depositOf(50000, "fixed", 90000), 50000);
  assert.equal(depositOf(50000, "none", 50), 0);
});

test("an event books every session far ahead, holds the slots, and totals sessions plus extras", async () => {
  const v = await venue();
  const { event, sessions, money } = await v.make();
  assert.equal(sessions.length, 3, "two courts at 10am and one at 12pm");
  assert.ok(sessions.every((s) => s.event_id === event.id && s.status === "confirmed" && s.source === "counter"));
  assert.equal(money.totalCents, 30000 + 20000);
  assert.equal(money.depositCents, 25000);
  assert.equal(money.dueNowCents, 25000);
  assert.equal(money.state, "deposit_due");
  assert.equal(await held(v.outlet.id, 600), 2, "both courts are held at 10am");
  assert.equal(await held(v.outlet.id, 720), 1);
  assert.ok(!canCustomerCancel({ ...sessions[0], cancel_hours: 12 }), "a customer cannot cancel one session of an event");
});

test("if one session cannot be booked, nothing is booked", async () => {
  const v = await venue();
  await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: far, startMin: 720, customer: { name: "Other" }, source: "counter", maxAdvanceDays: 365 });
  await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: far, startMin: 720, customer: { name: "Other" }, source: "counter", maxAdvanceDays: 365 });
  await assert.rejects(() => v.make(), GroupEventError);
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM group_events WHERE business_id = $1", [v.business.id]))!.c, 0);
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM bookings WHERE business_id = $1 AND date = $2 AND start_min = 600", [v.business.id, far]))!.c, 0, "the 10am sessions were removed again");
  await assert.rejects(() => v.make({ depositType: "fixed", depositValue: 9_000_000 }), GroupEventError, "a deposit above the total is refused");
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM bookings WHERE business_id = $1 AND event_id IS NOT NULL", [v.business.id]))!.c, 0);
});

test("one invoice, deposit then balance, spread over the sessions; closing counts it once", async () => {
  const v = await venue();
  const { event } = await v.make();
  const inv = await issueEventInvoice(event.id, v.business.id);
  assert.equal(inv.total_cents, 50000);
  assert.equal((await issueEventInvoice(event.id, v.business.id)).id, inv.id, "issuing twice gives the same invoice");
  let e = await payGroupEvent(event.id, v.business.id, { method: "bank_transfer" });
  assert.equal(e.paidNowCents, 25000, "with no amount given, the deposit is taken");
  assert.equal(e.money.state, "deposit_paid");
  assert.equal(e.money.balanceCents, 25000);
  assert.deepEqual(e.sessions.map((s) => s.paid_cents), [10000, 10000, 5000], "the deposit fills the sessions in date order");
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash", amountCents: 99999 }), GroupEventError, "more than the balance is refused");
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash", expectDueCents: 12345 }), GroupEventError, "a stale amount takes nothing");
  e = await payGroupEvent(event.id, v.business.id, { method: "cash" });
  assert.equal(e.money.state, "paid");
  assert.ok(e.sessions.every((s) => s.paid_cents === s.price_cents));
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash" }), GroupEventError);
  const takings = await counterTakings(v.outlet.id, today);
  assert.equal(takings.cashCents, 25000);
  assert.equal(takings.totalCents, 50000, "deposit and balance, each counted once");
  await assert.rejects(
    () => createOrder({ business: v.business, outlet: v.outlet, lines: [{ kind: "booking", id: e.sessions[0].id, qty: 1 }], method: "cash" }),
    PosError,
    "a session of an event is not paid on its own at the counter"
  );
});

test("the POS gets one order for what is due on an event, and payments as paid lines", async () => {
  const v = await venue(true);
  const { event } = await v.make();
  await syncPos(v.business.id);
  await syncPos(v.business.id);
  const rows = () => q<any>("SELECT * FROM pos_orders WHERE business_id = $1 ORDER BY created_at", [v.business.id]);
  let all = await rows();
  assert.equal(all.length, 1, "one order for the event, none per session, and no duplicate on a second sync");
  assert.equal(all[0].state, "open");
  assert.equal(all[0].amount_cents, 25000, "the deposit is what is due first");
  let day = await posDay(v.business.id, today, "BookItLah Online");
  assert.equal(day.open.length, 1, "a future event shows on today's till while money is due");
  // Deposit taken on the POS screen.
  const done = await posTakePayment(v.business.id, all[0].id, "card");
  assert.equal(done.paidCents, 25000);
  all = await rows();
  const order = all.find((r) => r.event_id)!;
  assert.equal(order.state, "open");
  assert.equal(order.amount_cents, 25000, "now the balance is due");
  assert.equal(all.filter((r) => r.payment_id && r.state === "paid" && r.tender === "Card").length, 1);
  // Balance recorded in BookItLah: it reaches the POS as a paid line and the order closes.
  await payGroupEvent(event.id, v.business.id, { method: "cash" });
  await syncPos(v.business.id);
  all = await rows();
  assert.equal(all.find((r) => r.event_id)!.state, "settled");
  day = await posDay(v.business.id, today, "BookItLah Online");
  assert.equal(day.totalCents, 50000, "the POS total equals what was paid, once");
  assert.equal(day.drawerCents, 25000);
  assert.equal(day.open.length, 0);
  assert.equal((await counterTakings(v.outlet.id, today)).totalCents, 50000, "BookItLah closing agrees with the POS");
  await assert.rejects(() => posTakePayment(v.business.id, order.id, "cash"), PosSyncError);
});

test("cancelling an event frees every slot; an unpaid invoice is voided, a paid one is kept", async () => {
  const v = await venue(true);
  const a = await v.make();
  await issueEventInvoice(a.event.id, v.business.id);
  await syncPos(v.business.id);
  let done = await cancelGroupEvent(a.event.id, v.business.id);
  assert.equal(done.freed, 3);
  assert.equal(done.invoiceState, "voided");
  assert.equal(await held(v.outlet.id, 600), 0, "the slots are free again");
  await syncPos(v.business.id);
  assert.equal((await q1<any>("SELECT state FROM pos_orders WHERE event_id = $1", [a.event.id]))!.state, "void");
  const b = await v.make();
  await payGroupEvent(b.event.id, v.business.id, { method: "cash" });
  done = await cancelGroupEvent(b.event.id, v.business.id);
  assert.equal(done.invoiceState, "kept");
  assert.equal(done.paidCents, 25000);
  const after = (await loadEvent(b.event.id, v.business.id))!;
  assert.equal(after.money.state, "cancelled");
  assert.equal(after.money.dueNowCents, 0);
  await assert.rejects(() => payGroupEvent(b.event.id, v.business.id, { method: "cash" }), GroupEventError);
});
