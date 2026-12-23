import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { availability, BookingError, createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { cancelSeries, createSeries, maxWeeksFrom } from "../lib/recurring";
import { addDays, myNow, weekdayOf } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);

async function setup(name: string, plan = "pro") {
  const user = await createUser({ name: "Owner", email: `${name}@example.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

const bookingsOf = (businessId: string) => q<any>("SELECT * FROM bookings WHERE business_id = $1 ORDER BY date, start_min", [businessId]);

test("a 4 week series makes 4 bookings one week apart with one series id", async () => {
  const { business, outlet, service } = await setup("series4");
  const res = await createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, weeks: 4, customer: { name: "Regular Ali", phone: "0123456789" } });
  assert.equal(res.created.length, 4);
  assert.equal(res.skipped.length, 0);
  assert.deepEqual(res.created.map((b) => b.date), [0, 7, 14, 21].map((n) => addDays(tomorrow, n)));
  const rows = await bookingsOf(business.id);
  assert.equal(rows.length, 4);
  for (const b of rows) {
    assert.equal(b.series_id, res.seriesId);
    assert.equal(b.start_min, 1200);
    assert.equal(b.status, "confirmed");
    assert.equal(b.source, "counter");
    assert.equal(weekdayOf(b.date), weekdayOf(tomorrow));
    assert.equal(b.resource_id, rows[0].resource_id, "the regular keeps the same court");
    assert.equal(b.customer_id, rows[0].customer_id);
  }
  assert.equal(new Set(rows.map((b) => b.code)).size, 4);
  // every week holds its slots
  assert.equal((await q("SELECT DISTINCT booking_id FROM booking_slots WHERE booking_id = ANY($1)", [rows.map((b) => b.id)])).length, 4);
});

test("a customer with no phone or email stays one customer across the series", async () => {
  const { business, outlet, service } = await setup("seriesanon");
  const res = await createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 600, weeks: 3, customer: { name: "Walk In" } });
  assert.equal(res.created.length, 3);
  assert.equal((await q("SELECT 1 FROM customers WHERE business_id = $1", [business.id])).length, 1);
  assert.equal(new Set((await bookingsOf(business.id)).map((b) => b.customer_id)).size, 1);
});

test("a week that is already full is skipped and reported, the others are created", async () => {
  const { business, outlet, service } = await setup("seriesskip");
  const week3 = addDays(tomorrow, 14);
  // both courts are taken in week 3
  for (const n of [1, 2]) await createBooking({ outlet, business, serviceId: service.id, date: week3, startMin: 1200, customer: { name: `Other ${n}`, phone: `01300000${n}0` }, source: "online" });
  // the regular's usual court is taken in week 2, so that week moves to the other court
  const blocker = await createBooking({ outlet, business, serviceId: service.id, date: addDays(tomorrow, 7), startMin: 1200, customer: { name: "Blocker", phone: "0141111111" }, source: "counter" });
  const res = await createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, weeks: 4, customer: { name: "Regular Siti", phone: "0129999999" } });
  assert.equal(res.created.length, 3);
  assert.deepEqual(res.skipped, [{ date: week3, reason: "SLOT_TAKEN" }]);
  assert.deepEqual(res.created.map((b) => b.date), [0, 7, 21].map((n) => addDays(tomorrow, n)));
  const mine = await q<any>("SELECT * FROM bookings WHERE series_id = $1", [res.seriesId]);
  assert.equal(mine.length, 3);
  assert.ok(!mine.some((b) => b.date === week3));
  const byDate = Object.fromEntries(mine.map((b) => [b.date, b.resource_id]));
  assert.equal(byDate[tomorrow], blocker.resource.id, "first free court");
  assert.notEqual(byDate[addDays(tomorrow, 7)], blocker.resource.id, "week 2 falls back to the other court");
  assert.equal(byDate[addDays(tomorrow, 21)], byDate[tomorrow], "and returns to the usual court after");
});

test("a time outside opening hours fails on the first week and creates nothing", async () => {
  const { business, outlet, service } = await setup("seriesclosed");
  await assert.rejects(createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 300, weeks: 2, customer: { name: "Early", phone: "0126666666" } }), (e: any) => e instanceof BookingError && e.code === "CLOSED");
  assert.equal((await bookingsOf(business.id)).length, 0);
});

test("when the first week is taken nothing is created", async () => {
  const { business, outlet, service } = await setup("seriesfirst");
  for (const n of [1, 2]) await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, customer: { name: `Other ${n}`, phone: `01300000${n}0` }, source: "counter" });
  await assert.rejects(
    createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, weeks: 4, customer: { name: "Late", phone: "0127777777" } }),
    (e: any) => e instanceof BookingError && e.code === "SLOT_TAKEN"
  );
  const rows = await bookingsOf(business.id);
  assert.equal(rows.length, 2, "only the two bookings that were already there");
  assert.ok(rows.every((b) => b.series_id === null));
  assert.equal((await q("SELECT 1 FROM customers WHERE business_id = $1 AND name = 'Late'", [business.id])).length, 0);
});

test("weeks beyond the 60 day window are refused before anything is booked", async () => {
  const { business, outlet, service } = await setup("serieswindow");
  const base = { outlet, business, serviceId: service.id, startMin: 1200, customer: { name: "Far", phone: "0128888888" } };
  const invalid = (e: any) => e instanceof BookingError && e.code === "INVALID";
  await assert.rejects(createSeries({ ...base, date: tomorrow, weeks: 12 }), invalid, "12 weeks is 77 days out");
  await assert.rejects(createSeries({ ...base, date: addDays(tomorrow, 20), weeks: 8 }), invalid);
  await assert.rejects(createSeries({ ...base, date: tomorrow, weeks: 1 }), invalid);
  await assert.rejects(createSeries({ ...base, date: tomorrow, weeks: 13 }), invalid);
  await assert.rejects(createSeries({ ...base, date: tomorrow, weeks: 2.5 }), invalid);
  assert.equal((await bookingsOf(business.id)).length, 0);
  assert.equal(maxWeeksFrom(tomorrow), 9);
  assert.equal(maxWeeksFrom(addDays(myNow().date, 60)), 1);
  // the longest series that fits is accepted
  const ok = await createSeries({ ...base, date: tomorrow, weeks: 8 });
  assert.equal(ok.created.length, 8);
});

test("cancelSeries cancels only the upcoming bookings of that series from a date, frees the slots and is tenant safe", async () => {
  const { business, outlet, service } = await setup("seriescancel");
  const other = await setup("seriesother");
  const res = await createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, weeks: 4, customer: { name: "Regular Tan", phone: "0121212121" } });
  const second = await createSeries({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1200, weeks: 4, customer: { name: "Regular Lee", phone: "0123434343" } });
  const week3 = addDays(tomorrow, 14);
  const week4 = addDays(tomorrow, 21);
  const single = await createBooking({ outlet, business, serviceId: service.id, date: week4, startMin: 900, customer: { name: "Regular Tan", phone: "0121212121" }, source: "counter" });

  // another business cannot cancel it
  assert.equal(await cancelSeries([other.outlet.id], res.seriesId, tomorrow), 0);
  assert.equal(await cancelSeries([], res.seriesId, tomorrow), 0);
  assert.equal((await q("SELECT 1 FROM bookings WHERE series_id = $1 AND status = 'confirmed'", [res.seriesId])).length, 4);

  assert.equal(await cancelSeries([outlet.id], res.seriesId, week3), 2);
  const mine = await q<any>("SELECT * FROM bookings WHERE series_id = $1 ORDER BY date", [res.seriesId]);
  assert.deepEqual(mine.map((b) => b.status), ["confirmed", "confirmed", "cancelled", "cancelled"]);
  const gone = mine.filter((b) => b.status === "cancelled").map((b) => b.id);
  assert.equal((await q("SELECT 1 FROM booking_slots WHERE booking_id = ANY($1)", [gone])).length, 0);
  assert.ok((await q("SELECT 1 FROM booking_slots WHERE booking_id = $1", [mine[0].id])).length > 0);
  // the freed court can be booked again
  assert.equal((await availability(outlet, service, week3, business)).find((s) => s.start === 1200)?.free.length, 1);
  // the other series and the customer's single booking are untouched
  assert.equal((await q("SELECT 1 FROM bookings WHERE series_id = $1 AND status = 'confirmed'", [second.seriesId])).length, 4);
  assert.equal((await q1<any>("SELECT status FROM bookings WHERE id = $1", [single.booking.id])).status, "confirmed");
  // running it again finds nothing left from that date
  assert.equal(await cancelSeries([outlet.id], res.seriesId, week3), 0);
  // a date in the past still only reaches bookings that are yet to come
  assert.equal(await cancelSeries([outlet.id], res.seriesId, addDays(tomorrow, -30)), 2);
});
