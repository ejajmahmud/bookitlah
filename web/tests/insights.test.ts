import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import {
  type BookingRow,
  buildInsights,
  forecastFromBookings,
  forecastWeek,
  type Insight,
  type InsightData,
  insightsFromData,
  lapsedRegulars,
  leadTime,
  loadInsightData,
  noShowHotspots,
  occupancyBlocks,
  peakHours,
  quietHours,
  rankInsights,
  readiness,
  repeatNoShows,
  revenueConcentration,
  serviceTrends,
  setupGaps,
  stockRunout,
  topInsight,
  unpaidBalances,
} from "../lib/insights";
import { createBusiness } from "../lib/onboarding";
import { addDays, myNow, weekdayOf } from "../lib/util";

const TODAY = "2026-06-15";
const ago = (n: number) => addDays(TODAY, -n);
/** Open 10am to 2pm every day. */
const HOURS = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [[600, 840]]]));

let seq = 0;
function bk(over: Partial<BookingRow> = {}): BookingRow {
  const date = over.date ?? ago(1);
  return {
    id: `b${++seq}`,
    customer_id: null,
    customer_name: "",
    service_id: "svc",
    service_name: "Court hire",
    date,
    start_min: 600,
    end_min: 660,
    status: "completed",
    source: "online",
    price_cents: 80_00,
    paid_cents: 80_00,
    created_date: addDays(date, -1),
    ...over,
  };
}

function data(over: Partial<InsightData> = {}): InsightData {
  return {
    today: TODAY,
    outlet: { open_hours: HOURS, gateway_active: true, published: true, description: "Four courts in Subang", cover_image: "/api/files/abc" },
    features: { peakPricing: true, growth: true },
    resourceCount: 1,
    services: [{ id: "svc", name: "Court hire", duration_min: 60, price_cents: 80_00 }],
    rules: [],
    bookings: [],
    products: [],
    completedVisits: 0,
    reviewCount: 0,
    ...over,
  };
}

/** Every day of the last 4 weeks: 10am, 11am and 12pm are booked, 1pm never is. */
function fourWeeks(hoursBooked = [600, 660, 720]) {
  const out: BookingRow[] = [];
  for (let d = 1; d <= 28; d++) for (const start of hoursBooked) out.push(bk({ date: ago(d), start_min: start, end_min: start + 60 }));
  return out;
}

test("occupancy: fill per weekday and hour over 4 weeks", () => {
  const blocks = occupancyBlocks(data({ bookings: fourWeeks() }));
  assert.equal(blocks.length, 7 * 4, "7 weekdays, 4 open hours");
  const full = blocks.find((b) => b.weekday === 1 && b.hour === 10)!;
  assert.equal(full.capacity, 240);
  assert.equal(full.fill, 1);
  assert.equal(full.revenueCents, 4 * 80_00);
  assert.equal(blocks.find((b) => b.weekday === 1 && b.hour === 13)!.fill, 0);
  // Cancelled bookings and bookings outside opening hours do not count.
  const extra = occupancyBlocks(data({ bookings: [bk({ status: "cancelled", start_min: 780, end_min: 840 }), bk({ start_min: 1200, end_min: 1260 })] }));
  assert.equal(extra.reduce((s, b) => s + b.booked, 0), 0);
});

test("quiet hours: fires for hours under 20% full every week, with the stated numbers", () => {
  const [i] = quietHours(data({ bookings: fourWeeks() }));
  assert.equal(i.id, "quiet-hours");
  assert.equal(i.severity, "opportunity");
  assert.match(i.title, /1:00pm to 2:00pm is nearly empty/);
  // 7 empty hours a week at RM80 an hour.
  assert.match(i.detail, /^7 hours a week go unsold/);
  assert.match(i.detail, /RM560\.00 a week/);
  // Ranking value: lifting 7 hours to the 75% venue average is 5.25 hours, RM420.
  assert.equal(i.valueCents, 420_00);
  assert.deepEqual(i.action, { label: "Add an off-peak price", href: "/portal/pricing" });
  assert.ok(i.evidence.some((e) => e.includes("75% full")));

  const starter = quietHours(data({ bookings: fourWeeks(), features: { peakPricing: false, growth: false } }))[0];
  assert.equal(starter.action, undefined, "no pricing link without the feature");
  assert.match(starter.detail, /Pro package/);
});

test("quiet hours: silent below 20 bookings, and when the hour is not consistently empty", () => {
  assert.deepEqual(quietHours(data({ bookings: fourWeeks().slice(0, 19) })), []);
  // 1pm booked in the two most recent weeks: 50% full overall.
  const halfFull = [...fourWeeks(), ...Array.from({ length: 14 }, (_, d) => bk({ date: ago(d + 1), start_min: 780, end_min: 840 }))];
  assert.deepEqual(quietHours(data({ bookings: halfFull })), []);
  // Under 20% overall would need 3 quiet weeks: one busy week out of four is 25%, so still silent.
  const oneWeek = [...fourWeeks(), ...Array.from({ length: 7 }, (_, d) => bk({ date: ago(d + 1), start_min: 780, end_min: 840 }))];
  assert.deepEqual(quietHours(data({ bookings: oneWeek })), []);
});

test("peak hours: fires when full hours have no peak price, and values +15%", () => {
  const [i] = peakHours(data({ bookings: fourWeeks() }));
  assert.equal(i.id, "peak-unpriced");
  // 21 full hours a week at RM80 is RM1,680; 15% of that is RM252.
  assert.equal(i.valueCents, 252_00);
  assert.match(i.detail, /RM1,680\.00 a week/);
  assert.match(i.detail, /about RM252\.00 a week/);
  assert.equal(i.action?.href, "/portal/pricing");
  assert.equal(peakHours(data({ bookings: fourWeeks(), features: { peakPricing: false, growth: false } }))[0].action, undefined);
});

test("peak hours: silent when a peak rule covers the hours, or the venue is not full", () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  const rule = (o: object) => ({ days: all, start_min: 600, end_min: 780, adjust_pct: 20, active: true, ...o });
  assert.deepEqual(peakHours(data({ bookings: fourWeeks(), rules: [rule({})] })), []);
  // A rule that stops at 12pm leaves the 12pm hour uncovered: 7 hours a week, RM560, +15% is RM84.
  assert.equal(peakHours(data({ bookings: fourWeeks(), rules: [rule({ end_min: 720 })] }))[0].valueCents, 84_00);
  // An off-peak discount or an inactive rule is not a peak price.
  assert.equal(peakHours(data({ bookings: fourWeeks(), rules: [rule({ adjust_pct: -10 })] })).length, 1);
  assert.equal(peakHours(data({ bookings: fourWeeks(), rules: [rule({ active: false })] })).length, 1);
  // A rule for weekends only leaves weekdays uncovered.
  assert.equal(peakHours(data({ bookings: fourWeeks(), rules: [rule({ days: [0, 6] })] }))[0].valueCents, Math.round((15 * 80_00 * 15) / 100));
  // 80% full is below the 85% line: two courts, three of every four hours sold on one of them.
  assert.deepEqual(peakHours(data({ bookings: fourWeeks(), resourceCount: 2 })), []);
});

/** 30 quiet morning bookings plus 10 on Saturday evenings, of which `missed` are no-shows. */
function noShowData(missed: number, source = "online") {
  const saturdays = Array.from({ length: 56 }, (_, d) => ago(d + 1)).filter((d) => weekdayOf(d) === 6);
  const mornings = Array.from({ length: 30 }, (_, i) => bk({ date: ago(i + 1), start_min: 600 }));
  const evenings = Array.from({ length: 10 }, (_, i) =>
    bk({ date: saturdays[i % saturdays.length], start_min: 1080 + (i % 3) * 60, end_min: 1140 + (i % 3) * 60, status: i < missed ? "no_show" : "completed", paid_cents: i < missed ? 0 : 80_00, source })
  );
  return [...mornings, ...evenings];
}

test("no-show hotspot: fires for a time band far above the venue average", () => {
  const [i] = noShowHotspots(data({ bookings: noShowData(4) }));
  assert.equal(i.id, "no-show-hotspot");
  assert.equal(i.severity, "action");
  assert.match(i.title, /^Saturday evenings \(from 5pm\) have 40% no-shows, against 10% overall$/);
  assert.equal(i.valueCents, 4 * 80_00);
  assert.ok(i.evidence.some((e) => e.includes("4 of 10 bookings did not turn up (40%)")));
  assert.ok(i.evidence.some((e) => e.includes("4 of 40 (10%)")));
  assert.ok(i.evidence.some((e) => e.startsWith("You take a deposit online")));
  assert.equal(i.action?.label, "Review the deposit");

  const noDeposit = noShowHotspots(data({ bookings: noShowData(4), outlet: { ...data().outlet, gateway_active: false } }))[0];
  assert.ok(noDeposit.evidence.some((e) => e.startsWith("You do not take a deposit online")));
  assert.equal(noDeposit.action?.label, "Turn on online deposits");
});

test("no-show hotspot: also catches a booking source, and stays silent below its thresholds", () => {
  const bySource = noShowHotspots(data({ bookings: noShowData(4, "whatsapp") }))[0];
  assert.ok(bySource.evidence.some((e) => e.startsWith("Bookings from WhatsApp: 4 of 10")));
  // Only 2 no-shows in total.
  assert.deepEqual(noShowHotspots(data({ bookings: noShowData(2) })), []);
  // Fewer than 30 past bookings.
  assert.deepEqual(noShowHotspots(data({ bookings: noShowData(4).slice(15) })), []);
  // No-shows spread evenly: every segment sits at the average.
  const even = Array.from({ length: 40 }, (_, i) => bk({ date: ago(i + 1), status: i % 8 === 0 ? "no_show" : "completed" }));
  assert.deepEqual(noShowHotspots(data({ bookings: even })), []);
});

test("repeat no-shows: names customers with 2 or more in 8 weeks", () => {
  const rows = [
    bk({ customer_id: "a", customer_name: "Ali", status: "no_show", paid_cents: 0, date: ago(3) }),
    bk({ customer_id: "a", customer_name: "Ali", status: "no_show", paid_cents: 20_00, date: ago(10) }),
    bk({ customer_id: "b", customer_name: "Bala", status: "no_show", paid_cents: 0, date: ago(5) }),
    bk({ customer_id: "b", customer_name: "Bala", status: "no_show", paid_cents: 0, date: ago(70) }), // outside 8 weeks
    bk({ customer_id: "c", customer_name: "Chong", status: "completed" }),
  ];
  const [i] = repeatNoShows(data({ bookings: rows }));
  assert.equal(i.title, "Ali has missed 2 bookings in 8 weeks");
  assert.equal(i.valueCents, 80_00 + 60_00);
  assert.deepEqual(i.evidence, ["Ali: 2 no-shows in 8 weeks, RM140.00 unpaid."]);
  assert.ok(!JSON.stringify(i).includes("Bala"));
  assert.deepEqual(repeatNoShows(data({ bookings: rows.filter((r) => r.date !== ago(10)) })), []);
});

test("lapsed regulars: fortnightly customers who have been away 3 weeks", () => {
  const visits = (id: string, name: string, days: number[], price = 80_00) => days.map((d) => bk({ customer_id: id, customer_name: name, date: ago(d), price_cents: price }));
  const rows = [
    ...visits("a", "Aminah", [60, 50, 40, 30]), // every 10 days, away 30: lapsed
    ...visits("b", "Bala", [40, 30, 20, 10]), // still coming
    ...visits("c", "Chong", [70, 50, 30]), // every 20 days: not a regular by this rule
    ...visits("d", "Devi", [60, 50, 40, 30]), // lapsed pattern, but has booked ahead
    bk({ customer_id: "d", customer_name: "Devi", date: addDays(TODAY, 2), status: "confirmed" }),
    ...visits("e", "Ehsan", [40, 30]), // only 2 visits
  ];
  const [i] = lapsedRegulars(data({ bookings: rows }));
  assert.equal(i.id, "lapsed-regulars");
  assert.equal(i.title, "Aminah used to come every fortnight and has stopped");
  assert.deepEqual(i.evidence, ["Aminah: 4 visits worth RM320.00, last seen 30 days ago."]);
  // RM80 a visit every 10 days is RM224 in 4 weeks.
  assert.equal(i.valueCents, 224_00);
  assert.equal(i.action?.href, "/portal/growth");
  assert.equal(lapsedRegulars(data({ bookings: rows, features: { peakPricing: false, growth: false } }))[0].action?.href, "/portal/customers");
  assert.deepEqual(lapsedRegulars(data({ bookings: rows.filter((r) => r.customer_id !== "a") })), []);
  // 20 days away is not yet 3 weeks.
  assert.deepEqual(lapsedRegulars(data({ bookings: visits("f", "Farah", [50, 40, 30, 20]) })), []);
});

test("service trends: more than 30% change with at least 6 bookings in one period", () => {
  const many = (service_id: string, service_name: string, before: number, now: number) => [
    ...Array.from({ length: before }, () => bk({ service_id, service_name, date: ago(20) })),
    ...Array.from({ length: now }, () => bk({ service_id, service_name, date: ago(5) })),
  ];
  const services = ["A", "B", "C", "D"].map((x) => ({ id: x, name: `Service ${x}`, duration_min: 60, price_cents: 80_00 }));
  const rows = [...many("A", "Service A", 3, 8), ...many("B", "Service B", 10, 5), ...many("C", "Service C", 4, 2), ...many("D", "Service D", 10, 9)];
  const out = serviceTrends(data({ bookings: rows, services }));
  assert.deepEqual(out.map((i) => i.id), ["services-falling", "services-rising"]);
  const [falling, rising] = out;
  assert.equal(falling.title, "Service B bookings are down 50% in 2 weeks");
  assert.equal(falling.valueCents, 5 * 80_00);
  assert.deepEqual(falling.evidence, ["Service B: 5 bookings in the last 2 weeks, 10 in the 2 weeks before (-50%)."]);
  assert.equal(rising.severity, "info");
  assert.deepEqual(rising.evidence, ["Service A: 8 bookings in the last 2 weeks, 3 in the 2 weeks before (+167%)."]);
  // Exactly 30% is not "more than 30%"; 4 to 2 has too few bookings.
  assert.deepEqual(serviceTrends(data({ bookings: [...many("D", "Service D", 10, 7), ...many("C", "Service C", 4, 2)], services })), []);
});

/** Two bookings on each of the same weekdays as the next 3 days, for the last 4 weeks, each made 5 days ahead. */
function leadHistory() {
  const out: BookingRow[] = [];
  for (let offset = 1; offset <= 3; offset++)
    for (let k = 1; k <= 4; k++)
      for (const start of [600, 660]) {
        const date = addDays(TODAY, offset - 7 * k);
        out.push(bk({ date, start_min: start, end_min: start + 60, created_date: addDays(date, -5) }));
      }
  return out;
}

test("lead time: flags the next 3 days when they are emptier than usual at this point", () => {
  const [i] = leadTime(data({ bookings: leadHistory() }));
  assert.equal(i.id, "lead-time");
  assert.equal(i.severity, "opportunity");
  assert.match(i.title, /100% still open/);
  // Usually 6 hours booked by now, none today: 6 hours at RM80.
  assert.equal(i.valueCents, 480_00);
  assert.ok(i.evidence[0].includes("5 days or less ahead (median of 24 bookings"));
  assert.ok(i.evidence.some((e) => e.includes("0 hours booked out of 12 hours open, so 100% is still empty")));
  assert.ok(i.evidence.some((e) => e.includes("usually had 6 hours booked")));
  assert.equal(i.action?.href, "/portal/growth");
  assert.equal(leadTime(data({ bookings: leadHistory(), features: { peakPricing: true, growth: false } }))[0].action?.href, "/portal/calendar");
});

test("lead time: plain information when the calendar is on pace, silent under 20 bookings", () => {
  const upcoming = [1, 2, 3].flatMap((o) => [600, 660].map((s) => bk({ date: addDays(TODAY, o), start_min: s, end_min: s + 60, status: "confirmed", created_date: TODAY })));
  const [i] = leadTime(data({ bookings: [...leadHistory(), ...upcoming] }));
  assert.equal(i.severity, "info");
  assert.equal(i.action, undefined);
  assert.ok(i.evidence.some((e) => e.includes("6 hours booked out of 12 hours open, so 50% is still empty")));
  // History booked on the day itself gives no "usual by now" figure, so an empty calendar is normal.
  const walkIns = leadHistory().map((b) => ({ ...b, created_date: b.date }));
  assert.equal(leadTime(data({ bookings: walkIns }))[0].severity, "info");
  assert.equal(leadTime(data({ bookings: walkIns }))[0].title, "Most customers book on the day");
  assert.deepEqual(leadTime(data({ bookings: leadHistory().slice(0, 19) })), []);
});

test("stock: products that run out within 7 days at the recent sales rate", () => {
  const products = [
    { id: "p1", name: "Shuttlecock tube", stock: 8, low_stock_at: 5, price_cents: 25_00, sold: 56 }, // 2 a day, 4 days left
    { id: "p2", name: "Grip tape", stock: 100, low_stock_at: 5, price_cents: 10_00, sold: 28 }, // 100 days
    { id: "p3", name: "Socks", stock: 0, low_stock_at: 5, price_cents: 15_00, sold: 2 }, // too few sales to project
    { id: "p4", name: "Water", stock: 8, low_stock_at: 5, price_cents: 2_00, sold: 28 }, // 8 days: just outside
  ];
  const [i] = stockRunout(data({ products }));
  assert.equal(i.id, "stock-runout");
  assert.equal(i.title, "Shuttlecock tube runs out in about 4 days");
  // Needs 14 in 7 days, has 8: 6 short at RM25.
  assert.equal(i.valueCents, 150_00);
  assert.equal(i.evidence[0], "Shuttlecock tube: 8 left, 56 sold in 28 days, about 4 days of stock.");
  assert.ok(i.evidence.some((e) => e.startsWith("1 of these is still above the low-stock level")));
  assert.equal(i.action?.href, "/portal/inventory");
  assert.deepEqual(stockRunout(data({ products: products.slice(1) })), []);
  const out = stockRunout(data({ products: [{ ...products[0], stock: 0 }] }))[0];
  assert.match(out.title, /is sold out/);
  assert.equal(out.valueCents, 14 * 25_00);
});

test("revenue concentration: one customer or service above 40%", () => {
  const services = ["A", "B", "C"].map((x) => ({ id: x, name: `Service ${x}`, duration_min: 60, price_cents: 80_00 }));
  const rows = Array.from({ length: 20 }, (_, i) =>
    bk({ date: ago(i + 1), customer_id: i < 12 ? "big" : `c${i % 4}`, customer_name: i < 12 ? "Syarikat Besar" : `Customer ${i % 4}`, service_id: i < 12 ? "A" : i < 16 ? "B" : "C", service_name: "x" })
  );
  const out = revenueConcentration(data({ bookings: rows, services }));
  assert.deepEqual(out.map((i) => i.id), ["concentration-customer", "concentration-service"]);
  assert.equal(out[0].title, "Syarikat Besar is 60% of your booking revenue");
  assert.equal(out[0].valueCents, 12 * 80_00);
  assert.equal(out[1].title, "Service A brings in 60% of your booking revenue");
  assert.ok(out.every((i) => i.severity === "info"));

  // Exactly 40% does not fire: 8 of 20.
  const flat = rows.map((r, i) => ({ ...r, customer_id: i < 8 ? "big" : `c${i % 4}`, service_id: i < 8 ? "A" : i < 14 ? "B" : "C" }));
  assert.deepEqual(revenueConcentration(data({ bookings: flat, services })), []);
  // Under 20 bookings, or a menu of fewer than 3 services, or fewer than 5 customers.
  assert.deepEqual(revenueConcentration(data({ bookings: rows.slice(0, 19), services })), []);
  assert.deepEqual(revenueConcentration(data({ bookings: rows, services: services.slice(0, 2) })).map((i) => i.id), ["concentration-customer"]);
  const fewCustomers = rows.map((r, i) => ({ ...r, customer_id: i < 12 ? "big" : "other" }));
  assert.deepEqual(revenueConcentration(data({ bookings: fewCustomers, services })).map((i) => i.id), ["concentration-service"]);
});

test("unpaid balances: past kept bookings in 30 days with money owed", () => {
  const rows = [
    bk({ customer_name: "Ali", date: ago(5), paid_cents: 30_00 }), // owes RM50
    bk({ customer_name: "Bala", date: ago(12), status: "confirmed", paid_cents: 0 }), // owes RM80
    bk({ date: ago(40), paid_cents: 0 }), // older than 30 days
    bk({ date: ago(3), status: "cancelled", paid_cents: 0 }),
    bk({ date: ago(3), status: "no_show", paid_cents: 0 }),
    bk({ date: addDays(TODAY, 2), status: "confirmed", paid_cents: 0 }), // not yet due
    bk({ date: TODAY, status: "confirmed", paid_cents: 0 }), // today: pays on arrival
    bk({ date: ago(2) }), // paid in full
  ];
  const [i] = unpaidBalances(data({ bookings: rows }));
  assert.equal(i.title, "RM130.00 is still owed on 2 past bookings");
  assert.equal(i.valueCents, 130_00);
  assert.equal(i.severity, "action");
  assert.equal(i.action?.href, "/portal/bookings");
  assert.equal(i.evidence.length, 2);
  assert.ok(i.evidence[0].startsWith("Bala"), "largest balance first");
  assert.deepEqual(unpaidBalances(data({ bookings: rows.slice(2) })), []);
});

test("setup gaps: each fires only for its own gap", () => {
  assert.deepEqual(setupGaps(data()), []);
  const o = data().outlet;
  const missed = [bk({ status: "no_show", paid_cents: 0 }), bk({ status: "no_show", paid_cents: 0 })];
  const pay = setupGaps(data({ outlet: { ...o, gateway_active: false }, bookings: missed }));
  assert.deepEqual(pay.map((i) => i.id), ["setup-payments"]);
  assert.equal(pay[0].valueCents, 160_00);
  assert.match(pay[0].detail, /2 bookings ended as a no-show with RM160\.00 unpaid/);
  assert.deepEqual(setupGaps(data({ outlet: { ...o, published: false } })).map((i) => i.id), ["setup-unpublished"]);
  const profile = setupGaps(data({ outlet: { ...o, description: " ", cover_image: "/images/sports.jpg" } }));
  assert.equal(profile[0].title, "Your booking page is missing a description and your own cover photo");
  assert.equal(setupGaps(data({ outlet: { ...o, cover_image: "/images/sports.jpg" } }))[0].title, "Your booking page is missing your own cover photo");
  assert.deepEqual(setupGaps(data({ completedVisits: 20 })).map((i) => i.id), ["setup-reviews"]);
  assert.deepEqual(setupGaps(data({ completedVisits: 19 })), []);
  assert.deepEqual(setupGaps(data({ completedVisits: 50, reviewCount: 1 })), []);
});

test("ranking: severity first, then value, capped at 12", () => {
  const mk = (id: string, severity: Insight["severity"], valueCents?: number): Insight => ({ id, severity, title: id, detail: "", evidence: [], valueCents });
  const ranked = rankInsights([mk("i1", "info", 999_00), mk("o1", "opportunity", 10_00), mk("a0", "action"), mk("a2", "action", 50_00), mk("o2", "opportunity", 70_00), mk("a1", "action", 90_00)]);
  assert.deepEqual(ranked.map((i) => i.id), ["a1", "a2", "a0", "o2", "o1", "i1"]);
  assert.equal(rankInsights(Array.from({ length: 30 }, (_, i) => mk(`x${i}`, "info", i))).length, 12);
});

test("no text contains an em dash, and an empty venue produces nothing misleading", () => {
  const busy = data({
    bookings: [...fourWeeks(), ...noShowData(4), ...leadHistory(), bk({ date: ago(4), paid_cents: 0, customer_name: "Ali" })],
    products: [{ id: "p", name: "Tube", stock: 1, low_stock_at: 5, price_cents: 25_00, sold: 30 }],
    outlet: { open_hours: HOURS, gateway_active: false, published: false, description: "", cover_image: "/images/sports.jpg" },
    completedVisits: 40,
  });
  const all = insightsFromData(busy);
  assert.ok(all.length >= 6 && all.length <= 12);
  assert.ok(!JSON.stringify(all).includes("\u2014"));
  assert.equal(all[0].severity, "action");
  assert.equal(readiness(busy).ready, true);
  // A brand new venue that is set up properly: nothing fires, and the page is told data is short.
  assert.deepEqual(insightsFromData(data()), []);
  assert.deepEqual(readiness(data({ bookings: [bk()] })), { bookings: 1, needed: 20, ready: false });
});

test("forecast: same-weekday average, confirmed so far, and an honest pace label", () => {
  const tomorrow = addDays(TODAY, 1);
  // The last 4 of tomorrow's weekday each had 3 bookings, 2 of them made at least a day ahead.
  const history = [1, 2, 3, 4].flatMap((k) => {
    const date = addDays(tomorrow, -7 * k);
    return [bk({ date, created_date: addDays(date, -3) }), bk({ date, created_date: addDays(date, -1) }), bk({ date, created_date: date })];
  });
  const confirmed = (count: number) => Array.from({ length: count }, () => bk({ date: tomorrow, status: "confirmed", created_date: TODAY }));
  const day = (rows: BookingRow[]) => forecastFromBookings(TODAY, rows)[0];
  const f = forecastFromBookings(TODAY, history);
  assert.equal(f.length, 7);
  assert.deepEqual(f.map((d) => d.date), [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(TODAY, n)));
  assert.deepEqual({ ...f[0] }, { date: tomorrow, weekday: weekdayOf(tomorrow), expected: 3, usualByNow: 2, confirmed: 0, pace: "behind" });
  assert.equal(f[1].expected, 0);
  assert.equal(day([...history, ...confirmed(2)]).pace, "on_track");
  assert.equal(day([...history, ...confirmed(1)]).pace, "behind");
  assert.equal(day([...history, ...confirmed(3)]).pace, "ahead");
  // Pending holds and cancellations are not counted as confirmed.
  assert.equal(day([...history, bk({ date: tomorrow, status: "pending" }), bk({ date: tomorrow, status: "cancelled" })]).confirmed, 0);
  // Under 10 bookings of history the pace is not claimed.
  assert.equal(day(history.slice(0, 9)).pace, "unknown");
  // A venue with 2 weeks of history averages over 2 weeks, not 4.
  assert.equal(day([...history.slice(0, 6), ...Array.from({ length: 6 }, () => bk({ date: ago(3) }))]).expected, 3);
});

// ---------- integration: real database, two tenants ----------
async function venue(name: string, customerName: string) {
  const user = await createUser({ name: "Owner", email: `${name}@example.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan: "pro" });
  const service = (await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]))!;
  const today = myNow().date;
  // One live booking through the real helper, which also creates the customer.
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: addDays(today, 1), startMin: 600, customer: { name: customerName, phone: name === "insa" ? "0121111111" : "0122222222" }, source: "counter" });
  // History cannot be made through createBooking (it refuses past dates), so copy the live row backwards.
  for (let d = 1; d <= 30; d++) {
    const status = d % 10 === 0 ? "no_show" : "completed";
    await q(
      `INSERT INTO bookings (code, business_id, outlet_id, resource_id, service_id, customer_id, service_name, date, start_min, end_min, status, source, price_cents, paid_cents, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'online',$12,$13, now() - ($14 || ' days')::interval)`,
      [`${name}-${d}`, business.id, outlet.id, booking.resource_id, service.id, booking.customer_id, service.name, addDays(today, -d), 600, 600 + service.duration_min, status, service.price_cents, d % 5 === 0 ? 0 : service.price_cents, String(d + 2)]
    );
  }
  const product = (await q<any>("INSERT INTO products (outlet_id, name, price_cents, stock) VALUES ($1,$2,1000,2) RETURNING id", [outlet.id, `${name} tube`]))[0];
  const order = (await q<any>("INSERT INTO orders (code, business_id, outlet_id, total_cents, date) VALUES ($1,$2,$3,20000,$4) RETURNING id", [`${name}-o1`, business.id, outlet.id, addDays(today, -2)]))[0];
  await q("INSERT INTO order_items (order_id, kind, ref_id, name, qty, unit_cents) VALUES ($1,'product',$2,'tube',20,1000)", [order.id, product.id]);
  return { business, outlet: (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]))!, service };
}

test("buildInsights runs against the database and never crosses tenants", async () => {
  const a = await venue("insa", "Aminah Alpha");
  const b = await venue("insb", "Zainal Zulu");

  const da = await loadInsightData(a.business, a.outlet);
  assert.equal(da.bookings.length, 31);
  assert.ok(da.bookings.every((x) => x.customer_name === "Aminah Alpha"));
  assert.equal(da.resourceCount, 2);
  assert.deepEqual(da.products.map((p) => [p.name, p.sold]), [["insa tube", 20]]);
  assert.equal(da.completedVisits, 27);
  assert.match(da.bookings[0].created_date, /^\d{4}-\d{2}-\d{2}$/);

  const ia = await buildInsights(a.business, a.outlet);
  const ib = await buildInsights(b.business, b.outlet);
  assert.ok(ia.length > 0 && ia.length <= 12);
  assert.ok(ib.length > 0 && ib.length <= 12);
  const ids = ia.map((i) => i.id);
  for (const expected of ["unpaid-balances", "repeat-no-shows", "stock-runout", "setup-payments", "setup-unpublished"]) assert.ok(ids.includes(expected), `expected ${expected} in ${ids.join(", ")}`);
  const textA = JSON.stringify(ia);
  const textB = JSON.stringify(ib);
  assert.ok(textA.includes("Aminah Alpha") && !textA.includes("Zainal Zulu") && !textA.includes("insb tube"));
  assert.ok(textB.includes("Zainal Zulu") && !textB.includes("Aminah Alpha") && !textB.includes("insa tube"));
  for (const i of ia) {
    assert.ok(i.title && i.detail && Array.isArray(i.evidence));
    if (i.action) assert.match(i.action.href, /^\/portal\//);
  }
  // Ranked: no action after an opportunity, no opportunity after information.
  const rank = { action: 0, opportunity: 1, info: 2 } as const;
  assert.deepEqual(ia.map((i) => rank[i.severity]), [...ia.map((i) => rank[i.severity])].sort());

  assert.deepEqual(await topInsight(a.business, a.outlet), ia[0]);
  // An outlet handed in with the wrong business is refused outright.
  await assert.rejects(loadInsightData(a.business, b.outlet), /does not belong/);

  const forecast = await forecastWeek(a.outlet);
  assert.equal(forecast.length, 7);
  assert.equal(forecast[0].confirmed, 1, "tomorrow's counter booking");
  assert.equal(forecast[0].expected, 1);
});
