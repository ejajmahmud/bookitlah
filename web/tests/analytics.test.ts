import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import {
  bookingHeatmap,
  bookingsBySource,
  bookingsByStatus,
  clampRange,
  customerMetrics,
  dailySeries,
  daysIn,
  leadTime,
  lossRates,
  occupancyByDay,
  outletComparison,
  periodComparison,
  periodTotals,
  previousRange,
  productSales,
  promoUsage,
  resourceUtilisation,
  revenueByMethod,
  servicePerformance,
  staffSales,
} from "../lib/analytics";
import { areaOf, axisTicks, compact, compactRm, donutSegments, heatLevel, hourLabel, linePoints, niceMax, pathOf, pctChange, scale, shareOf, shortDate, thinTicks } from "../lib/chart-math";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { createOrder } from "../lib/pos";
import { instantOf, myNow, weekdayOf } from "../lib/util";

// A fixed week in the past: Monday 2 March 2026 to Sunday 8 March 2026.
const FROM = "2026-03-02";
const TO = "2026-03-08";
// Open 10am to 10pm Monday to Saturday, closed on Sunday.
const HOURS = { "0": [], "1": [[600, 1320]], "2": [[600, 1320]], "3": [[600, 1320]], "4": [[600, 1320]], "5": [[600, 1320]], "6": [[600, 1320]] };

let n = 0;

async function setup(name: string) {
  const user = await createUser({ name: "Owner", email: `${name}@analytics.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan: "pro" });
  await q("UPDATE outlets SET open_hours = $2 WHERE id = $1", [outlet.id, JSON.stringify(HOURS)]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  const resources = await q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [outlet.id]);
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  assert.equal(resources.length, 2);
  return { business, outlet: live!, resources, service: service! };
}
type Venue = Awaited<ReturnType<typeof setup>>;

async function customer(x: Venue, name: string) {
  return (await q<any>("INSERT INTO customers (business_id, name, phone) VALUES ($1,$2,$3) RETURNING *", [x.business.id, name, `6012000${String(++n).padStart(4, "0")}`]))[0];
}

async function book(
  x: Venue,
  o: { date: string; start?: number; mins?: number; status?: string; source?: string; price?: number; customerId?: string | null; resource?: number; promo?: string; discount?: number; createdAt?: Date }
) {
  const start = o.start ?? 600;
  const end = start + (o.mins ?? 60);
  const res = x.resources[o.resource ?? 0];
  const status = o.status ?? "confirmed";
  const b = (
    await q<any>(
      `INSERT INTO bookings (code, business_id, outlet_id, resource_id, service_id, customer_id, service_name, date, start_min, end_min, status, source, price_cents, promo_code, discount_cents, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [`AN${String(++n).padStart(6, "0")}`, x.business.id, x.outlet.id, res.id, x.service.id, o.customerId ?? null, x.service.name, o.date, start, end, status, o.source ?? "online", o.price ?? 5000, o.promo ?? "", o.discount ?? 0, o.createdAt ?? instantOf(o.date, 0)]
    )
  )[0];
  // Cancelled and no-show bookings give their slots back, as cancelBooking does.
  if (["confirmed", "checked_in", "completed", "pending"].includes(status)) {
    for (let m = start; m < end; m += 15) await q("INSERT INTO booking_slots (resource_id, date, slot_min, booking_id) VALUES ($1,$2,$3,$4)", [res.id, o.date, m, b.id]);
  }
  return b;
}

async function pay(x: Venue, o: { date: string; cents: number; online?: boolean; method?: string; bookingId?: string; status?: string; purpose?: string }) {
  await q(
    "INSERT INTO payments (business_id, outlet_id, booking_id, purpose, method, amount_cents, online, status, date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [x.business.id, x.outlet.id, o.bookingId ?? null, o.purpose ?? "booking", o.method ?? (o.online ? "fpx" : "cash"), o.cents, o.online ?? false, o.status ?? "paid", o.date]
  );
}

test("ranges: previous period has the same length and long ranges are clamped", () => {
  assert.equal(weekdayOf(FROM), 1, "the test week starts on a Monday");
  assert.equal(daysIn(FROM, TO), 7);
  assert.deepEqual(previousRange(FROM, TO), { from: "2026-02-23", to: "2026-03-01" });
  assert.deepEqual(previousRange("2026-03-01", "2026-03-01"), { from: "2026-02-28", to: "2026-02-28" });
  assert.deepEqual(clampRange("2020-01-01", "2026-03-08"), { from: "2025-03-08", to: "2026-03-08" });
  assert.equal(daysIn("2025-03-08", "2026-03-08"), 366);
  assert.deepEqual(clampRange("2026-03-08", "2026-03-01"), { from: "2026-03-08", to: "2026-03-08" });
});

test("period comparison: totals for the range and the range before it, with the online and counter split", async () => {
  const x = await setup("compare");
  const b1 = await book(x, { date: "2026-03-02", price: 6000, source: "online" });
  await book(x, { date: "2026-03-03", price: 4000, source: "counter" });
  await book(x, { date: "2026-03-04", status: "cancelled" });
  await book(x, { date: "2026-03-05", status: "no_show", source: "whatsapp" });
  await book(x, { date: "2026-02-25", price: 3000 }); // previous period
  await pay(x, { date: "2026-03-02", cents: 6000, online: true, bookingId: b1.id });
  await pay(x, { date: "2026-03-03", cents: 4000, method: "cash" });
  await pay(x, { date: "2026-03-03", cents: 1500, method: "duitnow_qr" });
  await pay(x, { date: "2026-03-04", cents: 9900, online: true, status: "pending" }); // unpaid, ignored
  await pay(x, { date: "2026-03-04", cents: 7900, online: true, purpose: "subscription" }); // not venue income
  await pay(x, { date: "2026-02-25", cents: 3000, online: true });
  await pay(x, { date: "2026-02-22", cents: 100000 }); // before the previous period

  const ids = [x.outlet.id];
  const cmp = await periodComparison(ids, FROM, TO);
  assert.deepEqual([cmp.previousFrom, cmp.previousTo], ["2026-02-23", "2026-03-01"]);
  assert.equal(cmp.current.revenue, 11500);
  assert.equal(cmp.current.online, 6000);
  assert.equal(cmp.current.counter, 5500);
  assert.equal(cmp.current.payments, 3);
  assert.equal(cmp.current.bookings, 2);
  assert.equal(cmp.current.bookedValue, 10000);
  assert.equal(cmp.current.avgBookingValue, 5000);
  assert.equal(cmp.current.cancelled, 1);
  assert.equal(cmp.current.noShows, 1);
  assert.equal(cmp.current.cancelRate, 25);
  assert.equal(cmp.current.noShowRate, 25);
  assert.equal(cmp.previous.revenue, 3000);
  assert.equal(cmp.previous.bookings, 1);
  assert.deepEqual(await lossRates(ids, FROM, TO), { kept: 2, cancelled: 1, noShows: 1, cancelRate: 25, noShowRate: 25 });

  const series = await dailySeries(ids, FROM, TO);
  assert.equal(series.length, 7);
  assert.deepEqual(series[0], { date: "2026-03-02", revenue: 6000, online: 6000, counter: 0, bookings: 1 });
  assert.deepEqual(series[1], { date: "2026-03-03", revenue: 5500, online: 0, counter: 5500, bookings: 1 });
  assert.equal(series.reduce((s, d) => s + d.revenue, 0), cmp.current.revenue);

  const methods = await revenueByMethod(ids, FROM, TO);
  assert.deepEqual(methods.map((m) => [m.method, m.cents]), [["fpx", 6000], ["cash", 4000], ["duitnow_qr", 1500]]);
  const sources = await bookingsBySource(ids, FROM, TO);
  assert.deepEqual(sources.map((s) => [s.source, s.bookings]), [["online", 1], ["counter", 1], ["counter_qr", 0], ["whatsapp", 0], ["api", 0]]);
  const statuses = Object.fromEntries((await bookingsByStatus(ids, FROM, TO)).map((s) => [s.status, s.bookings]));
  assert.deepEqual(statuses, { confirmed: 2, cancelled: 1, no_show: 1 });
});

test("customers: new against returning, repeat rate, spend per visit and top spenders", async () => {
  const x = await setup("customers");
  const old = await customer(x, "Old Timer");
  const fresh = await customer(x, "First Visit");
  const keen = await customer(x, "Keen Newcomer");
  await book(x, { date: "2026-02-10", customerId: old.id }); // long before the range
  const b1 = await book(x, { date: "2026-03-02", customerId: old.id });
  const b2 = await book(x, { date: "2026-03-03", customerId: fresh.id });
  const b3 = await book(x, { date: "2026-03-04", customerId: keen.id });
  const b4 = await book(x, { date: "2026-03-05", customerId: keen.id });
  await book(x, { date: "2026-03-06", customerId: (await customer(x, "Cancelled Only")).id, status: "cancelled" });
  await pay(x, { date: "2026-03-02", cents: 5000, bookingId: b1.id });
  await pay(x, { date: "2026-03-03", cents: 2000, bookingId: b2.id });
  await pay(x, { date: "2026-03-04", cents: 6000, bookingId: b3.id });
  await pay(x, { date: "2026-03-05", cents: 7000, bookingId: b4.id });

  const c = await customerMetrics([x.outlet.id], FROM, TO);
  assert.equal(c.active, 3, "a customer who only cancelled is not counted");
  assert.equal(c.fresh, 2);
  assert.equal(c.returning, 1);
  assert.equal(c.repeaters, 2, "one came back from before, one visited twice in the range");
  assert.equal(c.repeatRate, 67);
  assert.equal(c.visits, 4);
  assert.equal(c.avgSpendPerVisit, 5000);
  assert.deepEqual(c.top.map((t) => [t.name, t.spend, t.visits]), [["Keen Newcomer", 13000, 2], ["Old Timer", 5000, 1], ["First Visit", 2000, 1]]);

  // Looking at February instead, the old customer is the new one.
  const feb = await customerMetrics([x.outlet.id], "2026-02-01", "2026-02-28");
  assert.deepEqual([feb.active, feb.fresh, feb.returning, feb.repeatRate], [1, 1, 0, 0]);
});

test("heatmap: bookings land on their Malaysia weekday and hour", async () => {
  const x = await setup("heat");
  // 7am on Tuesday in Malaysia is 11pm on Monday in UTC. It must still count as Tuesday 7am.
  await book(x, { date: "2026-03-03", start: 420 });
  await book(x, { date: "2026-03-02", start: 600 });
  await book(x, { date: "2026-03-02", start: 645, resource: 1 }); // 10:45am still belongs to the 10am column
  await book(x, { date: "2026-03-07", start: 1380 }); // Saturday 11pm
  await book(x, { date: "2026-03-08", start: 0 }); // Sunday midnight
  await book(x, { date: "2026-03-02", start: 900, status: "cancelled" });
  const cells = await bookingHeatmap([x.outlet.id], FROM, TO);
  assert.deepEqual(cells, [
    { weekday: 0, hour: 0, value: 1 },
    { weekday: 1, hour: 10, value: 2 },
    { weekday: 2, hour: 7, value: 1 },
    { weekday: 6, hour: 23, value: 1 },
  ]);
});

test("occupancy and utilisation: booked slots over bookable slots, per day, per outlet and per resource", async () => {
  const x = await setup("occupancy");
  await book(x, { date: "2026-03-02", start: 600, mins: 60 }); // 4 slots on the first court
  await book(x, { date: "2026-03-02", start: 720, mins: 120 }); // 8 slots on the first court
  await book(x, { date: "2026-03-04", start: 600, mins: 180, resource: 1 }); // 12 slots on the second court
  await book(x, { date: "2026-03-05", start: 600, status: "cancelled" }); // holds no slots

  const occ = await occupancyByDay([x.outlet], FROM, TO);
  assert.equal(occ.days.length, 7);
  // Two courts, open 12 hours: 2 x 48 slots a day.
  assert.deepEqual(occ.days[0], { date: "2026-03-02", booked: 12, capacity: 96, pct: 13 });
  assert.deepEqual(occ.days[2], { date: "2026-03-04", booked: 12, capacity: 96, pct: 13 });
  assert.deepEqual(occ.days[3], { date: "2026-03-05", booked: 0, capacity: 96, pct: 0 });
  assert.deepEqual(occ.days[6], { date: "2026-03-08", booked: 0, capacity: 0, pct: 0 }, "closed on Sunday");
  assert.equal(occ.booked, 24);
  assert.equal(occ.capacity, 6 * 96);
  assert.equal(occ.pct, 4);
  assert.deepEqual(occ.byOutlet, [{ outlet_id: x.outlet.id, booked: 24, capacity: 576, pct: 4 }]);

  const use = await resourceUtilisation([x.outlet], FROM, TO);
  assert.equal(use.length, 2);
  const [first, second] = [use.find((u) => u.id === x.resources[0].id)!, use.find((u) => u.id === x.resources[1].id)!];
  assert.deepEqual([first.bookings, first.hours, first.bookableHours, first.pct], [2, 3, 72, 4]);
  assert.deepEqual([second.bookings, second.hours, second.bookableHours, second.pct], [1, 3, 72, 4]);
  assert.equal(first.outlet, x.outlet.name);

  // A single fully booked day on one court is 100 percent for that court and half for the outlet.
  for (let m = 600; m < 1320; m += 60) await book(x, { date: "2026-03-06", start: m });
  const day = await occupancyByDay([x.outlet], "2026-03-06", "2026-03-06");
  assert.equal(day.pct, 50);
  const dayUse = await resourceUtilisation([x.outlet], "2026-03-06", "2026-03-06");
  assert.deepEqual(dayUse.map((u) => u.pct).sort((a, b) => a - b), [0, 100]);

  const rows = await outletComparison([x.outlet], FROM, TO);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].bookings, 15);
  assert.equal(rows[0].cancelled, 1);
});

test("services, lead time and promo codes", async () => {
  const x = await setup("services");
  await book(x, { date: "2026-03-02", price: 4000, createdAt: instantOf("2026-03-02", 540) }); // same day
  await book(x, { date: "2026-03-03", price: 6000, promo: "RAYA10", discount: 600, createdAt: instantOf("2026-03-01", 1380) }); // 2 days ahead
  // Made at 1am Malaysia time on 25 Feb, which is still 24 Feb in UTC: 10 days ahead, not 11.
  await book(x, { date: "2026-03-07", price: 5000, promo: "RAYA10", discount: 500, createdAt: instantOf("2026-02-25", 60) });
  await book(x, { date: "2026-03-05", price: 9000, promo: "RAYA10", discount: 900, status: "cancelled" });

  const s = await servicePerformance([x.outlet.id], FROM, TO);
  assert.deepEqual(s.map((r) => [r.name, r.bookings, r.revenue, r.avg]), [[x.service.name, 3, 15000, 5000]]);
  const lead = await leadTime([x.outlet.id], FROM, TO);
  assert.deepEqual(lead, { bookings: 3, avgDays: 4, sameDay: 1, oneToTwoDays: 1, threeToSevenDays: 0, overAWeek: 1 });
  assert.deepEqual(await promoUsage([x.outlet.id], FROM, TO), [{ code: "RAYA10", uses: 2, discount_cents: 1100, revenue: 11000 }]);
});

test("staff and product sales come from counter orders", async () => {
  const x = await setup("counter");
  const today = myNow().date;
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock, low_stock_at) VALUES ($1,'Grip tape',1500,6,5) RETURNING *", [x.outlet.id]))[0];
  const other = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock) VALUES ($1,'Shuttle tube',4000,20) RETURNING *", [x.outlet.id]))[0];
  const ali = (await q<any>("INSERT INTO members (business_id, name, role) VALUES ($1,'Ali','staff') RETURNING *", [x.business.id]))[0];
  const mei = (await q<any>("INSERT INTO members (business_id, name, role) VALUES ($1,'Mei','staff') RETURNING *", [x.business.id]))[0];
  await createOrder({ business: x.business, outlet: x.outlet, method: "cash", memberId: ali.id, lines: [{ kind: "product", id: product.id, qty: 3 }], customer: { name: "Walk In", phone: "0123334444" } });
  await createOrder({ business: x.business, outlet: x.outlet, method: "card", memberId: mei.id, lines: [{ kind: "product", id: other.id, qty: 1 }] });

  const staff = await staffSales([x.outlet.id], today, today);
  assert.deepEqual(staff.map((s) => [s.name, s.sales_cents, s.items, s.orders]), [["Ali", 4500, 3, 1], ["Mei", 4000, 1, 1]]);
  const products = await productSales([x.outlet.id], today, today);
  assert.deepEqual(products.map((r) => [r.name, r.qty, r.revenue, r.stock, r.low]), [["Grip tape", 3, 4500, 3, true], ["Shuttle tube", 1, 4000, 19, false]]);
  const c = await customerMetrics([x.outlet.id], today, today);
  assert.deepEqual([c.active, c.fresh, c.visits], [1, 1, 2], "a counter sale is a visit, with or without a named customer");
  assert.equal(c.top[0].spend, 4500);
  assert.deepEqual((await revenueByMethod([x.outlet.id], today, today)).map((m) => m.method).sort(), ["card", "cash"]);
});

test("another business's data is never included", async () => {
  const a = await setup("mine");
  const b = await setup("theirs");
  const today = myNow().date;
  const theirs = await customer(b, "Their Customer");
  const bk = await book(b, { date: "2026-03-02", customerId: theirs.id, promo: "THEIRS", discount: 500 });
  await pay(b, { date: "2026-03-02", cents: 99900, online: true, bookingId: bk.id });
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock) VALUES ($1,'Their product',2000,5) RETURNING *", [b.outlet.id]))[0];
  const seller = (await q<any>("INSERT INTO members (business_id, name, role) VALUES ($1,'Their staff','staff') RETURNING *", [b.business.id]))[0];
  await createOrder({ business: b.business, outlet: b.outlet, method: "cash", memberId: seller.id, lines: [{ kind: "product", id: product.id, qty: 1 }] });

  const mine = await book(a, { date: "2026-03-03", price: 1000 });
  await pay(a, { date: "2026-03-03", cents: 1000, bookingId: mine.id });

  const ids = [a.outlet.id];
  const t = await periodTotals(ids, FROM, TO);
  assert.deepEqual([t.revenue, t.bookings, t.customers], [1000, 1, 0]);
  assert.equal((await dailySeries(ids, FROM, TO)).reduce((s, d) => s + d.revenue, 0), 1000);
  assert.deepEqual(await bookingHeatmap(ids, FROM, TO), [{ weekday: 2, hour: 10, value: 1 }]);
  assert.equal((await occupancyByDay([a.outlet], FROM, TO)).booked, 4);
  assert.deepEqual((await resourceUtilisation([a.outlet], FROM, TO)).map((u) => u.outlet_id), [a.outlet.id, a.outlet.id]);
  assert.deepEqual(await promoUsage(ids, FROM, TO), []);
  assert.deepEqual((await customerMetrics(ids, FROM, TO)).top, []);
  assert.equal((await customerMetrics(ids, FROM, TO)).active, 0);
  assert.deepEqual(await staffSales(ids, today, today), []);
  assert.deepEqual(await productSales(ids, today, today), []);
  assert.deepEqual(await revenueByMethod(ids, today, today), []);
  assert.deepEqual((await outletComparison([a.outlet], FROM, TO)).map((o) => [o.id, o.revenue]), [[a.outlet.id, 1000]]);
  // Asking for both outlets is the only way to see both, and that list only ever comes from portalCtx.
  assert.equal((await periodTotals([a.outlet.id, b.outlet.id], FROM, TO)).revenue, 100900);
});

test("empty ranges and empty outlet lists return zeros instead of throwing", async () => {
  const x = await setup("empty");
  for (const [ids, outlets] of [[[x.outlet.id], [x.outlet]], [[], []]] as [string[], any[]][]) {
    const from = "2020-01-06";
    const to = "2020-01-12";
    const cmp = await periodComparison(ids, from, to);
    for (const t of [cmp.current, cmp.previous]) for (const v of Object.values(t)) assert.equal(v, 0);
    const series = await dailySeries(ids, from, to);
    assert.equal(series.length, 7);
    assert.ok(series.every((d) => d.revenue === 0 && d.online === 0 && d.counter === 0 && d.bookings === 0));
    assert.deepEqual(await revenueByMethod(ids, from, to), []);
    assert.deepEqual((await bookingsBySource(ids, from, to)).map((s) => s.bookings), [0, 0, 0, 0, 0]);
    assert.deepEqual(await bookingsByStatus(ids, from, to), []);
    assert.deepEqual(await bookingHeatmap(ids, from, to), []);
    const occ = await occupancyByDay(outlets, from, to);
    assert.deepEqual([occ.booked, occ.pct, occ.days.length], [0, 0, 7]);
    assert.equal(occ.capacity, outlets.length ? 576 : 0);
    assert.deepEqual(await servicePerformance(ids, from, to), []);
    const use = await resourceUtilisation(outlets, from, to);
    assert.equal(use.length, outlets.length ? 2 : 0);
    assert.ok(use.every((u) => u.hours === 0 && u.pct === 0 && u.bookings === 0));
    assert.deepEqual(await customerMetrics(ids, from, to), { active: 0, fresh: 0, returning: 0, repeaters: 0, repeatRate: 0, visits: 0, avgSpendPerVisit: 0, top: [] });
    assert.deepEqual(await staffSales(ids, from, to), []);
    assert.deepEqual(await leadTime(ids, from, to), { bookings: 0, avgDays: 0, sameDay: 0, oneToTwoDays: 0, threeToSevenDays: 0, overAWeek: 0 });
    assert.deepEqual(await productSales(ids, from, to), []);
    assert.deepEqual(await promoUsage(ids, from, to), []);
    assert.equal((await outletComparison(outlets, from, to)).length, outlets.length);
  }
});

test("chart maths: tidy axes, tick thinning and scaling", () => {
  assert.equal(niceMax(0), 1);
  assert.equal(niceMax(-5), 1);
  assert.equal(niceMax(7), 10);
  assert.equal(niceMax(23), 25);
  assert.equal(niceMax(130), 200);
  assert.deepEqual(axisTicks(3, 4, true), [0, 1, 2, 3]);
  assert.deepEqual(axisTicks(7, 4, true), [0, 2, 4, 6, 8]);
  assert.deepEqual(axisTicks(123456), [0, 50000, 100000, 150000]);
  assert.deepEqual(axisTicks(0), [0, 0.25]);
  assert.deepEqual(axisTicks(0, 4, true), [0, 1]);
  assert.deepEqual(axisTicks(100), [0, 25, 50, 75, 100]);
  for (const max of [1, 9, 99, 101, 12345, 987654]) {
    const t = axisTicks(max, 4, true);
    assert.ok(t[t.length - 1] >= max && t.length <= 6, `axis covers ${max}`);
  }

  assert.deepEqual(thinTicks(0, 7), []);
  assert.deepEqual(thinTicks(1, 7), [0]);
  assert.deepEqual(thinTicks(5, 7), [0, 1, 2, 3, 4]);
  assert.deepEqual(thinTicks(8, 4), [0, 3, 7]);
  assert.deepEqual(thinTicks(9, 4), [0, 3, 6, 8]);
  assert.deepEqual(thinTicks(30, 7), [0, 5, 10, 15, 20, 25, 29]);
  assert.deepEqual(thinTicks(10, 1), [0]);
  for (let count = 1; count <= 400; count++) {
    const t = thinTicks(count, 7);
    assert.ok(t.length <= 7, `${count} points never give more than 7 labels`);
    assert.equal(t[0], 0);
    assert.equal(t[t.length - 1], count - 1, "the last point is always labelled");
    assert.ok(t.every((v, i) => i === 0 || v > t[i - 1]), "labels stay in order with no repeats");
  }

  assert.equal(scale(50, 200), 25);
  assert.equal(scale(5, 0), 0);
  assert.equal(scale(500, 100), 100);
  assert.equal(scale(-1, 100), 0);
  assert.deepEqual(linePoints([0, 50, 100], 100), [[0, 100], [50, 50], [100, 0]]);
  assert.deepEqual(linePoints([40], 80), [[0, 50], [100, 50]]);
  assert.deepEqual(linePoints([], 80), []);
  assert.equal(pathOf([[0, 100], [50, 50]]), "M0 100 L50 50");
  assert.equal(areaOf([[0, 100], [50, 50]]), "M0 100 L50 50 L50 100 L0 100 Z");
  assert.equal(areaOf([]), "");

  assert.equal(pctChange(112, 100), 12);
  assert.equal(pctChange(50, 100), -50);
  assert.equal(pctChange(5, 0), null);
  assert.equal(pctChange(0, 0), null);
  assert.equal(shareOf(1, 3), 33);
  assert.equal(shareOf(1, 0), 0);
  assert.deepEqual(donutSegments([1, 1, 2]), [{ pct: 25, offset: 0 }, { pct: 25, offset: 25 }, { pct: 50, offset: 50 }]);
  assert.deepEqual(donutSegments([0, 0]), [{ pct: 0, offset: 0 }, { pct: 0, offset: 0 }]);
  assert.deepEqual([0, 1, 3, 5, 8, 10].map((v) => heatLevel(v, 10)), [0, 1, 2, 2, 4, 4]);
  assert.equal(heatLevel(3, 0), 0);
  assert.equal(compact(950), "950");
  assert.equal(compact(1234), "1.2k");
  assert.equal(compact(2500000), "2.5m");
  assert.equal(compactRm(150000), "RM1.5k");
  assert.equal(shortDate("2026-12-03"), "3 Dec");
  assert.equal(shortDate("Court 1"), "Court 1");
  assert.deepEqual([0, 9, 12, 13, 23].map(hourLabel), ["12am", "9am", "12pm", "1pm", "11pm"]);
});
