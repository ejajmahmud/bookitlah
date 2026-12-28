import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { canCustomerCancel, createBooking } from "../lib/booking";
import { counterTakings } from "../lib/closing";
import { q, q1 } from "../lib/db";
import { cancelGroupEvent, createGroupEvent, depositOf, GroupEventError, issueEventInvoice, loadEvent, payGroupEvent } from "../lib/groupevents";
import { recordInvoicePayment } from "../lib/invoicing";
import { createBusiness } from "../lib/onboarding";
import { createOrder, PosError } from "../lib/pos";
import { EVENT_TENDER, posDay, syncPos } from "../lib/possync";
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

test("an event is quoted first: nothing is held until the deposit is paid", async () => {
  const v = await venue();
  const { event, sessions, money } = await v.make();
  assert.equal(event.status, "pending");
  assert.equal(sessions.length, 0);
  assert.equal(money.held, false);
  assert.equal(money.totalCents, 30000 + 20000, "two courts at 10am, one at 12pm, plus catering");
  assert.equal(money.depositCents, 25000);
  assert.equal(money.dueNowCents, 25000);
  assert.equal(money.state, "deposit_due");
  assert.equal(await held(v.outlet.id, 600), 0, "the slots are still open to others");
});

test("a typed price is per person on a per-person service, so the deposit follows the real total", async () => {
  const v = await venue();
  await q("UPDATE services SET per_person = true, min_pax = 2, max_pax = 16, price_cents = 3000 WHERE id = $1", [v.service.id]);
  const list = await v.make({ sessions: [{ serviceId: v.service.id, date: far, startMin: 600, pax: 10 }], extras: [] });
  assert.equal(list.money.totalCents, 30000, "10 people at the list price of RM30");
  assert.equal(list.money.depositCents, 15000);
  const special = await v.make({ sessions: [{ serviceId: v.service.id, date: far, startMin: 600, pax: 10, priceCents: 2500 }], extras: [], depositType: "percent", depositValue: 30 });
  assert.equal(special.money.totalCents, 25000, "10 people at a special RM25 each");
  assert.equal(special.money.depositCents, 7500);
  await assert.rejects(() => v.make({ sessions: [{ serviceId: v.service.id, date: far, startMin: 600, pax: 30 }] }), GroupEventError, "more people than one session takes is refused, not cut down");
});

test("a session that is not free is refused when the event is saved; a deposit above the total too", async () => {
  const v = await venue();
  const other = () => createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: far, startMin: 720, customer: { name: "Other" }, source: "counter", maxAdvanceDays: 365 });
  await other();
  await other();
  await assert.rejects(() => v.make(), GroupEventError);
  assert.equal((await q1<any>("SELECT COUNT(*)::int AS c FROM group_events WHERE business_id = $1", [v.business.id]))!.c, 0);
  assert.equal(await held(v.outlet.id, 600), 0, "the check left nothing behind");
  await assert.rejects(() => v.make({ sessions: [{ serviceId: v.service.id, date: far, startMin: 600, priceCents: 10000 }], depositType: "fixed", depositValue: 9_000_000 }), GroupEventError);
});

test("with no deposit asked, the slots are reserved straight away", async () => {
  const v = await venue();
  const e = await v.make({ depositType: "none", depositValue: 0 });
  assert.equal(e.event.status, "confirmed");
  assert.equal(e.sessions.length, 3);
  assert.equal(await held(v.outlet.id, 600), 2);
  assert.equal(e.money.dueNowCents, 50000);
});

test("the payment that covers the deposit reserves the slots; then the balance; closing counts each once", async () => {
  const v = await venue();
  const { event } = await v.make();
  const inv = await issueEventInvoice(event.id, v.business.id);
  assert.equal(inv.total_cents, 50000);
  assert.equal((await issueEventInvoice(event.id, v.business.id)).id, inv.id, "issuing twice gives the same invoice");
  // Less than the deposit: recorded, but nothing is reserved yet.
  let e = await payGroupEvent(event.id, v.business.id, { method: "bank_transfer", amountCents: 10000 });
  assert.equal(e.heldNow, false);
  assert.equal(e.money.held, false);
  assert.equal(e.money.depositDueCents, 15000);
  assert.equal(await held(v.outlet.id, 600), 0);
  // The rest of the deposit: now the slots are taken.
  e = await payGroupEvent(event.id, v.business.id, { method: "bank_transfer" });
  assert.equal(e.paidNowCents, 15000, "with no amount given, what is left of the deposit is taken");
  assert.equal(e.heldNow, true);
  assert.equal(e.event.status, "confirmed");
  assert.equal(e.money.state, "deposit_paid");
  assert.equal(await held(v.outlet.id, 600), 2);
  assert.equal(await held(v.outlet.id, 720), 1);
  assert.ok(e.sessions.every((s) => s.event_id === event.id && s.source === "counter"));
  assert.ok(!canCustomerCancel({ ...e.sessions[0], cancel_hours: 12 }), "a customer cannot cancel one session of an event");
  assert.deepEqual(e.sessions.map((s) => s.paid_cents), [10000, 10000, 5000], "what was paid fills the sessions in date order");
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash", amountCents: 99999 }), GroupEventError, "more than the balance is refused");
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash", expectDueCents: 12345 }), GroupEventError, "a stale amount takes nothing");
  e = await payGroupEvent(event.id, v.business.id, { method: "cash" });
  assert.equal(e.money.state, "paid");
  assert.ok(e.sessions.every((s) => s.paid_cents === s.price_cents));
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash" }), GroupEventError);
  const takings = await counterTakings(v.outlet.id, today);
  assert.equal(takings.cashCents, 25000);
  assert.equal(takings.totalCents, 50000);
  await assert.rejects(
    () => createOrder({ business: v.business, outlet: v.outlet, lines: [{ kind: "booking", id: e.sessions[0].id, qty: 1 }], method: "cash" }),
    PosError,
    "a session of an event is not paid on its own at the counter"
  );
});

test("if a slot has gone when the deposit is paid, no money is recorded and nothing is half held", async () => {
  const v = await venue();
  const { event } = await v.make();
  const other = () => createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: far, startMin: 720, customer: { name: "Other" }, source: "counter", maxAdvanceDays: 365 });
  await other();
  await other();
  await assert.rejects(() => payGroupEvent(event.id, v.business.id, { method: "cash" }), GroupEventError);
  const after = (await loadEvent(event.id, v.business.id))!;
  assert.equal(after.money.paidCents, 0);
  assert.equal(after.event.status, "pending");
  assert.equal(await held(v.outlet.id, 600), 0, "the 10am sessions were given back");
});

test("the POS hears about an event only when it is paid in full, as one sale outside the drawer", async () => {
  const v = await venue(true);
  const { event } = await v.make();
  const rows = () => q<any>("SELECT * FROM pos_orders WHERE business_id = $1 ORDER BY created_at", [v.business.id]);
  await syncPos(v.business.id);
  assert.equal((await rows()).length, 0, "a quoted event is not in the POS");
  await payGroupEvent(event.id, v.business.id, { method: "card" });
  await syncPos(v.business.id);
  assert.equal((await rows()).length, 0, "nor is one with only its deposit paid, and its sessions are not sent one by one");
  await payGroupEvent(event.id, v.business.id, { method: "cash" });
  await syncPos(v.business.id);
  await syncPos(v.business.id);
  const all = await rows();
  assert.equal(all.length, 1, "one sale, and a second sync adds nothing");
  assert.equal(all[0].state, "paid");
  assert.equal(all[0].amount_cents, 50000);
  assert.equal(all[0].tender, EVENT_TENDER);
  const day = await posDay(v.business.id, today, "BookItLah Online");
  assert.equal(day.totalCents, 50000);
  assert.equal(day.drawerCents, 0, "the cash was counted in BookItLah's closing, not in the POS drawer");
  assert.equal(day.open.length, 0);
  assert.equal((await counterTakings(v.outlet.id, today)).totalCents, 50000);
  // An ordinary invoice payment still arrives on its own.
  const { createManualInvoice } = await import("../lib/invoicing");
  const inv = await createManualInvoice({ businessId: v.business.id, outletId: v.outlet.id, customer: { name: "Plain" }, lines: [{ name: "Hall hire", qty: 1, cents: 7000 }] });
  await recordInvoicePayment(inv.id, v.business.id, { amountCents: 7000, method: "cash" });
  await syncPos(v.business.id);
  assert.equal((await rows()).filter((r) => r.payment_id).length, 1);
});

test("cancelling: a quoted event has nothing to free, a reserved one frees its slots, paid money is kept on the invoice", async () => {
  const v = await venue();
  const a = await v.make();
  await issueEventInvoice(a.event.id, v.business.id);
  let done = await cancelGroupEvent(a.event.id, v.business.id);
  assert.equal(done.freed, 0);
  assert.equal(done.invoiceState, "voided");
  const b = await v.make();
  await payGroupEvent(b.event.id, v.business.id, { method: "cash" });
  assert.equal(await held(v.outlet.id, 600), 2);
  done = await cancelGroupEvent(b.event.id, v.business.id);
  assert.equal(done.freed, 3);
  assert.equal(done.invoiceState, "kept");
  assert.equal(done.paidCents, 25000);
  assert.equal(await held(v.outlet.id, 600), 0);
  const after = (await loadEvent(b.event.id, v.business.id))!;
  assert.equal(after.money.state, "cancelled");
  assert.equal(after.money.dueNowCents, 0);
  await assert.rejects(() => payGroupEvent(b.event.id, v.business.id, { method: "cash" }), GroupEventError);
});
