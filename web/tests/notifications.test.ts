import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { createBooking } from "../lib/booking";
import { closingDifference, counterTakings, recentClosings, saveClosing } from "../lib/closing";
import { q, q1 } from "../lib/db";
import { notifyVenue } from "../lib/messages";
import { listNotifications, markAllRead, notify, notifyRefundDue, unreadCount } from "../lib/notifications";
import { createBusiness } from "../lib/onboarding";
import { createOrder } from "../lib/pos";
import { addDays, myNow } from "../lib/util";

const day = addDays(myNow().date, 2);
let n = 0;

async function setup() {
  const tag = `n${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@notif.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Courts`, category: "sports", units: 2, plan: "pro" });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

test("notifications: business-wide and outlet scoping, unread count, mark all as read", async () => {
  const a = await setup();
  const other = await setup();
  const second = (await q<any>("INSERT INTO outlets (business_id, name, slug) VALUES ($1,'Second','second-notif-outlet') RETURNING *", [a.business.id]))[0];
  assert.equal(await notify(a.business.id, { kind: "booking", title: "For everyone" }), true);
  await notify(a.business.id, { outletId: a.outlet.id, kind: "booking", title: "First outlet", body: "Body", href: "/portal/bookings" });
  await notify(a.business.id, { outletId: second.id, kind: "stock", title: "Second outlet" });

  const all = [a.outlet.id, second.id];
  assert.equal(await unreadCount(a.business.id, all), 3, "the owner sees every outlet");
  assert.equal(await unreadCount(a.business.id, [a.outlet.id]), 2, "staff tied to one outlet see theirs and business-wide ones");
  assert.deepEqual((await listNotifications(a.business.id, [second.id], 100)).map((x) => x.title).sort(), ["For everyone", "Second outlet"]);
  assert.equal(await unreadCount(a.business.id, []), 1, "with no outlets only business-wide ones show");
  assert.equal((await listNotifications(a.business.id, all, 2)).length, 2, "the limit is respected");
  const first = (await listNotifications(a.business.id, [a.outlet.id], 100)).find((x) => x.title === "First outlet");
  assert.equal(first.body, "Body");
  assert.equal(first.href, "/portal/bookings");
  assert.equal(first.read_at, null);

  assert.equal(await unreadCount(other.business.id, [other.outlet.id]), 0, "another business sees nothing");
  assert.equal(await unreadCount(other.business.id, all), 0, "even when it passes someone else's outlet ids");
  assert.equal((await listNotifications(other.business.id, all, 100)).length, 0);
  assert.equal(await markAllRead(other.business.id, all), 0, "and cannot mark them as read");
  assert.equal(await unreadCount(a.business.id, all), 3);

  assert.equal(await markAllRead(a.business.id, [a.outlet.id]), 2, "only what this person can see is marked");
  assert.equal(await unreadCount(a.business.id, [a.outlet.id]), 0);
  assert.equal(await unreadCount(a.business.id, all), 1, "the other outlet's notification stays unread");
  assert.equal((await listNotifications(a.business.id, all, 100)).length, 3, "read notifications stay in the list");
});

test("notify never throws, and a refund notification points at the refund queue", async () => {
  const a = await setup();
  assert.equal(await notify("no-such-business", { kind: "booking", title: "Lost" }), false);
  assert.equal(await notify(a.business.id, { kind: "booking", title: "" }), false);
  await notifyRefundDue(a.business.id, a.outlet.id, 4550);
  const rows = await listNotifications(a.business.id, [a.outlet.id], 10);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "refund");
  assert.equal(rows[0].href, "/portal/refunds");
  assert.match(rows[0].body, /RM45\.50/);
});

test("notifyVenue creates a notification even when email alerts are off", async () => {
  const v = await setup();
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, startMin: 600, customer: { name: "Cust", phone: "0123334444" }, source: "online" });
  await q("UPDATE outlets SET notify_email = false WHERE id = $1", [v.outlet.id]);
  await notifyVenue(booking.id, "booked");
  await notifyVenue(booking.id, "cancelled");
  const emails = await q<any>("SELECT id FROM messages WHERE business_id = $1 AND kind LIKE 'venue_%'", [v.business.id]);
  assert.equal(emails.length, 0, "no email goes out");
  const rows = await q<any>("SELECT * FROM notifications WHERE business_id = $1 ORDER BY created_at, kind", [v.business.id]);
  assert.deepEqual(rows.map((r) => r.kind).sort(), ["booking", "cancel"]);
  for (const r of rows) {
    assert.equal(r.outlet_id, v.outlet.id);
    assert.equal(r.href, `/portal/bookings?date=${day}`);
  }
  assert.match(rows.find((r) => r.kind === "booking").title, /Cust/);
  assert.match(rows.find((r) => r.kind === "cancel").title, new RegExp(booking.code));
});

test("POS: crossing the low stock level creates exactly one stock notification", async () => {
  const { business, outlet } = await setup();
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, cost_cents, stock, low_stock_at) VALUES ($1,'Grip tape',1500,500,8,5) RETURNING *", [outlet.id]))[0];
  const stock = async () => q<any>("SELECT * FROM notifications WHERE business_id = $1 AND kind = 'stock'", [business.id]);
  const sell = (qty: number) => createOrder({ business, outlet, method: "cash", lines: [{ kind: "product", id: product.id, qty }] });

  await sell(2); // 8 to 6, still above the level
  assert.equal((await stock()).length, 0);
  await sell(1); // 6 to 5, reaches the level
  const first = await stock();
  assert.equal(first.length, 1);
  assert.equal(first[0].outlet_id, outlet.id);
  assert.match(first[0].title, /Grip tape/);
  assert.match(first[0].body, /^5 left/);
  assert.equal(first[0].href, "/portal/inventory");
  await sell(2); // 5 to 3, already below
  assert.equal((await stock()).length, 1, "a further sale below the level does not alert again");

  // A failed sale rolls back and must not leave an alert behind.
  const other = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock, low_stock_at) VALUES ($1,'Shuttle',900,6,5) RETURNING *", [outlet.id]))[0];
  await assert.rejects(createOrder({ business, outlet, method: "cash", lines: [{ kind: "product", id: other.id, qty: 2 }, { kind: "product", id: product.id, qty: 99 }] }));
  assert.equal((await stock()).length, 1);
  assert.equal((await q1<any>("SELECT stock FROM products WHERE id = $1", [other.id])).stock, 6);
});

test("cash closing: over, short and balanced", () => {
  assert.deepEqual(closingDifference(35000, 10000, 25000), { cents: 0, state: "balanced", label: "Balanced" });
  assert.deepEqual(closingDifference(35550, 10000, 25000), { cents: 550, state: "over", label: "Over" });
  assert.deepEqual(closingDifference(34000, 10000, 25000), { cents: -1000, state: "short", label: "Short" });
  assert.deepEqual(closingDifference(0, 0, 0), { cents: 0, state: "balanced", label: "Balanced" });
  assert.equal(closingDifference(5000, 0, 0).state, "over");
  assert.equal(closingDifference(0, 0, 1).state, "short");
});

test("cash closing: expected cash is the day's counter cash, one closing per outlet and day", async () => {
  const { business, outlet } = await setup();
  const b = await setup();
  const today = myNow().date;
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock, low_stock_at) VALUES ($1,'Water',300,100,0) RETURNING *", [outlet.id]))[0];
  await createOrder({ business, outlet, method: "cash", lines: [{ kind: "product", id: product.id, qty: 4 }] });
  await createOrder({ business, outlet, method: "cash", lines: [{ kind: "product", id: product.id, qty: 1 }] });
  await createOrder({ business, outlet, method: "duitnow_qr", lines: [{ kind: "product", id: product.id, qty: 2 }] });
  // Online, unpaid and other-day payments must not count.
  await q(
    `INSERT INTO payments (business_id, outlet_id, purpose, provider, method, amount_cents, online, status, date) VALUES
     ($1,$2,'booking','hitpay','fpx',9900,true,'paid',$3), ($1,$2,'counter','counter','cash',7700,false,'pending',$3), ($1,$2,'counter','counter','cash',5500,false,'paid',$4)`,
    [business.id, outlet.id, today, addDays(today, -1)]
  );

  const t = await counterTakings(outlet.id, today);
  assert.equal(t.cashCents, 1500);
  assert.equal(t.byMethod.find((m) => m.key === "duitnow_qr")!.cents, 600);
  assert.equal(t.byMethod.find((m) => m.key === "card")!.cents, 0);
  assert.equal(t.totalCents, 2100);
  assert.equal((await counterTakings(b.outlet.id, today)).totalCents, 0, "another outlet sees none of it");

  const first = await saveClosing(outlet.id, today, { countedCents: 11000, floatCents: 10000, note: "First count", byName: "Owner" });
  assert.equal(first.expected_cents, 1500);
  assert.equal(closingDifference(first.counted_cents, first.float_cents, first.expected_cents).label, "Short");
  const again = await saveClosing(outlet.id, today, { countedCents: 11500, floatCents: 10000, note: "Recount", byName: "Manager" });
  assert.equal(again.id, first.id, "saving again updates the same row");
  assert.equal(closingDifference(again.counted_cents, again.float_cents, again.expected_cents).label, "Balanced");
  const rows = await recentClosings(outlet.id, 30);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].note, "Recount");
  assert.equal(rows[0].by_name, "Manager");
  assert.equal((await recentClosings(b.outlet.id, 30)).length, 0);
});
