import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { plainBrief } from "../lib/ai";
import { createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { emit } from "../lib/events";
import { createBusiness } from "../lib/onboarding";
import { createOrder, PosError } from "../lib/pos";
import { listVenues } from "../lib/public";
import { snapshot, staffEarnings } from "../lib/reports";
import { addDays, myNow } from "../lib/util";
import { handleInbound } from "../lib/wabot";

const tomorrow = addDays(myNow().date, 1);

async function setup(name: string, plan = "pro") {
  const user = await createUser({ name: "Owner", email: `${name}@flows.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Barbers`, category: "barber", units: 2, plan, area: "Bangsar" });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet: live!, service: service! };
}

test("POS: prices come from the database, stock goes down, staff are credited, invoice is issued", async () => {
  const { business, outlet, service } = await setup("pos");
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, cost_cents, stock) VALUES ($1,'Pomade',3500,1500,3) RETURNING *", [outlet.id]))[0];
  const barber = (await q<any>("INSERT INTO members (business_id, name, role, commission_pct, base_salary_cents) VALUES ($1,'Ali','staff',30,150000) RETURNING *", [business.id]))[0];
  const { order, invoice } = await createOrder({
    business, outlet, method: "cash", memberId: barber.id,
    lines: [{ kind: "product", id: product.id, qty: 2, cents: 1 }, { kind: "service", id: service.id, qty: 1, cents: 1 }],
    customer: { name: "Zul", phone: "0191234567", email: "zul@flows.test" },
  });
  assert.equal(order.total_cents, 2 * 3500 + service.price_cents, "client-sent prices are ignored");
  assert.equal(invoice.total_cents, order.total_cents);
  assert.equal((await q1<any>("SELECT stock FROM products WHERE id = $1", [product.id])).stock, 1);
  await assert.rejects(createOrder({ business, outlet, method: "cash", lines: [{ kind: "product", id: product.id, qty: 2 }] }), PosError);
  assert.equal((await q1<any>("SELECT stock FROM products WHERE id = $1", [product.id])).stock, 1, "a failed sale changes nothing");
  await assert.rejects(createOrder({ business, outlet, method: "cash", lines: [{ kind: "custom", name: "Tip", qty: 1, cents: 500 }] }), PosError, "custom lines need a manager");
  const pay = await q1<any>("SELECT * FROM payments WHERE order_id = $1", [order.id]);
  assert.equal(pay.online, false);
  assert.equal((await q("SELECT 1 FROM commissions WHERE business_id = $1", [business.id])).length, 0, "counter sales carry no commission");
  const earn = (await staffEarnings(business.id, myNow().month)).find((e) => e.id === barber.id);
  assert.equal(earn.sales_cents, order.total_cents);
  assert.equal(earn.commission_cents, Math.round(order.total_cents * 0.3));
  assert.equal(earn.total_cents, 150000 + earn.commission_cents);
});

test("POS: another business's products and bookings cannot be sold", async () => {
  const a = await setup("tenant-a");
  const b = await setup("tenant-b");
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock) VALUES ($1,'Wax',2000,5) RETURNING *", [b.outlet.id]))[0];
  const { booking } = await createBooking({ outlet: b.outlet, business: b.business, serviceId: b.service.id, date: tomorrow, startMin: 600, customer: { name: "X" }, source: "counter" });
  await assert.rejects(createOrder({ business: a.business, outlet: a.outlet, method: "cash", lines: [{ kind: "product", id: product.id, qty: 1 }] }), PosError);
  await assert.rejects(createOrder({ business: a.business, outlet: a.outlet, method: "cash", lines: [{ kind: "booking", id: booking.id, qty: 1 }] }), PosError);
  assert.equal((await q1<any>("SELECT stock FROM products WHERE id = $1", [product.id])).stock, 5);
});

test("POS: paying a booking balance settles it and it cannot be paid twice", async () => {
  const { business, outlet, service } = await setup("balance");
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 660, customer: { name: "Y", phone: "0181112222" }, source: "counter" });
  await createOrder({ business, outlet, method: "duitnow_qr", lines: [{ kind: "booking", id: booking.id, qty: 1 }] });
  const b = await q1<any>("SELECT * FROM bookings WHERE id = $1", [booking.id]);
  assert.equal(b.paid_cents, b.price_cents);
  await assert.rejects(createOrder({ business, outlet, method: "cash", lines: [{ kind: "booking", id: booking.id, qty: 1 }] }), PosError);
});

test("WhatsApp: a customer books by chat, lists and cancels; STOP opts out", async () => {
  const { business, outlet } = await setup("chat");
  const phone = "60135550001";
  assert.match((await handleInbound(phone, "hello"))!, /Send BOOK/);
  assert.match((await handleInbound(phone, `BOOK ${outlet.slug}`))!, /Reply with a number/);
  assert.match((await handleInbound(phone, "1"))!, /Which day/);
  const later = addDays(myNow().date, 3); // far enough ahead to stay outside the cancellation window at any time of day
  const times = (await handleInbound(phone, `${later.slice(8)}/${later.slice(5, 7)}`))!;
  assert.match(times, /1\. /);
  const done = (await handleInbound(phone, "1"))!;
  assert.match(done, /Booked\./);
  const code = /Code (BK[A-Z0-9]+)/.exec(done)![1];
  const row = await q1<any>("SELECT * FROM bookings WHERE code = $1", [code]);
  assert.equal(row.source, "whatsapp");
  assert.equal(row.status, "confirmed");
  assert.equal(row.business_id, business.id);
  assert.match((await handleInbound(phone, "MY"))!, new RegExp(code));
  assert.match((await handleInbound("60139999999", `CANCEL ${code}`))!, /could not find/, "another number cannot cancel it");
  assert.match((await handleInbound(phone, `cancel ${code}`))!, /is cancelled/);
  assert.equal((await q1<any>("SELECT status FROM bookings WHERE code = $1", [code])).status, "cancelled");
  await handleInbound(phone, "STOP");
  assert.equal((await q1<any>("SELECT marketing_ok FROM customers WHERE phone = $1", [phone])).marketing_ok, false);
});

test("WhatsApp: Starter venues are not bookable by chat, and the owner can block a slot", async () => {
  const starter = await setup("chat-starter", "starter");
  assert.match((await handleInbound("60135550002", `BOOK ${starter.outlet.slug}`))!, /takes bookings here/);
  const pro = await setup("boss");
  await q("UPDATE businesses SET wa_owner_phone = '60135550003' WHERE id = $1", [pro.business.id]);
  assert.match((await handleInbound("60135550003", "brief"))!, /today so far/);
  assert.match((await handleInbound("60135550003", "BLOCK Barber 1 12:00-13:00 tomorrow"))!, /is blocked/);
  assert.equal((await q("SELECT 1 FROM closures WHERE outlet_id = $1", [pro.outlet.id])).length, 1);
});

test("public listing hides unpublished, suspended and expired-trial businesses", async () => {
  const live = await setup("visible");
  const hidden = await setup("hidden");
  const suspended = await setup("suspended");
  const expired = await setup("expired");
  await q("UPDATE outlets SET published = false WHERE id = $1", [hidden.outlet.id]);
  await q("UPDATE businesses SET status = 'suspended' WHERE id = $1", [suspended.business.id]);
  await q("UPDATE businesses SET trial_ends_at = now() - interval '1 day' WHERE id = $1", [expired.business.id]);
  const slugs = (await listVenues({ limit: 60 })).map((v) => v.slug);
  assert.ok(slugs.includes(live.outlet.slug));
  for (const x of [hidden, suspended, expired]) assert.ok(!slugs.includes(x.outlet.slug));
  assert.ok((await listVenues({ q: "haircut bangsar" })).some((v) => v.slug === live.outlet.slug), "search matches service names and area");
});

test("webhooks are queued only for Multi-branch, and the overview is built from real figures", async () => {
  const pro = await setup("hook-pro");
  const multi = await setup("hook-multi", "multi");
  for (const x of [pro, multi]) await q("INSERT INTO webhook_endpoints (business_id, url, secret) VALUES ($1,'https://example.test/hook','s')", [x.business.id]);
  await emit(pro.business.id, "booking.confirmed", { code: "A" });
  await emit(multi.business.id, "booking.confirmed", { code: "B" });
  const rows = await q<any>("SELECT d.payload FROM webhook_deliveries d JOIN webhook_endpoints w ON w.id = d.endpoint_id WHERE w.business_id = ANY($1)", [[pro.business.id, multi.business.id]]);
  assert.deepEqual(rows.map((r) => r.payload.code), ["B"]);
  const brief = plainBrief(await snapshot(multi.business, [multi.outlet]));
  assert.match(brief, /today so far 0 bookings, RM0\.00 received/);
});
