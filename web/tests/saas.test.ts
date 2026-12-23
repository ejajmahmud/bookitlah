import assert from "node:assert/strict";
import { test } from "node:test";
import { changePassword, checkLogin, createUser, rateCount, rateLimit } from "../lib/accounts";
import { availability, BookingError, createBooking, rescheduleBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { notifyVenue } from "../lib/messages";
import { createBusiness } from "../lib/onboarding";
import { addDays, myNow } from "../lib/util";

const day = addDays(myNow().date, 2);
let n = 0;

async function setup() {
  const tag = `s${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@saas.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Courts`, category: "sports", units: 2 });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

test("moving a booking frees the old slot, takes the new one, and keeps price and payment", async () => {
  const v = await setup();
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, startMin: 600, customer: { name: "A", email: "a@saas.test" }, source: "counter" });
  await q("UPDATE bookings SET paid_cents = 2000, reminder_sent_at = now() WHERE id = $1", [booking.id]);
  const { booking: moved, from } = await rescheduleBooking({ bookingId: booking.id, outlet: v.outlet, date: day, startMin: 840 });
  assert.equal(from.start_min, 600);
  assert.equal(moved.start_min, 840);
  assert.equal(moved.end_min, 900);
  assert.equal(moved.resource_id, booking.resource_id, "stays on the same court when it is free");
  assert.equal(moved.price_cents, booking.price_cents);
  assert.equal(moved.paid_cents, 2000);
  assert.equal(moved.reminder_sent_at, null, "the reminder is sent again for the new time");
  assert.equal(moved.moved_count, 1);
  const slots = await availability(v.outlet, v.service, day, v.business);
  assert.equal(slots.find((s) => s.start === 600)?.free.length, 2, "old slot is free on both courts");
  assert.equal(slots.find((s) => s.start === 840)?.free.length, 1);
});

test("a move onto a taken slot leaves the booking exactly where it was", async () => {
  const v = await setup();
  const mk = (start: number, name: string) => createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, startMin: start, customer: { name }, source: "counter" });
  const a = await mk(600, "A");
  await mk(720, "B");
  await mk(720, "C"); // both courts now taken at 12pm
  await assert.rejects(rescheduleBooking({ bookingId: a.booking.id, outlet: v.outlet, date: day, startMin: 720 }), (e: any) => e instanceof BookingError && e.code === "SLOT_TAKEN");
  const still = await q1<any>("SELECT * FROM bookings WHERE id = $1", [a.booking.id]);
  assert.equal(still.start_min, 600);
  assert.equal((await q("SELECT 1 FROM booking_slots WHERE booking_id = $1", [a.booking.id])).length, 4, "its original slots are still locked");
  await assert.rejects(rescheduleBooking({ bookingId: a.booking.id, outlet: v.outlet, date: day, startMin: 300 }), (e: any) => e.code === "CLOSED");
  const other = await setup();
  await assert.rejects(rescheduleBooking({ bookingId: a.booking.id, outlet: other.outlet, date: day, startMin: 660 }), (e: any) => e.code === "NOT_FOUND", "another business cannot move it");
});

test("changing a password needs the current one and marks older sessions as out of date", async () => {
  const user = await createUser({ name: "P", email: "pw@saas.test", password: "OldPassw0rd" });
  assert.equal((await q1<any>("SELECT password_changed_at FROM users WHERE id = $1", [user.id])).password_changed_at, null);
  assert.equal(await changePassword(user.id, "wrong", "NewPassw0rd"), false);
  assert.ok(await checkLogin("pw@saas.test", "OldPassw0rd"));
  assert.equal(await changePassword(user.id, "OldPassw0rd", "NewPassw0rd"), true);
  assert.equal(await checkLogin("pw@saas.test", "OldPassw0rd"), null);
  assert.ok(await checkLogin("pw@saas.test", "NewPassw0rd"));
  assert.ok((await q1<any>("SELECT password_changed_at FROM users WHERE id = $1", [user.id])).password_changed_at);
  const google = await createUser({ name: "G", email: "g@saas.test" });
  assert.equal(await changePassword(google.id, "", "FirstPassw0rd"), true, "an account without a password can set one");
});

test("venue alerts go to the owner and managers, and can be switched off", async () => {
  const v = await setup();
  const mgr = await createUser({ name: "Mgr", email: "mgr@saas.test", password: "Passw0rd!x" });
  const staff = await createUser({ name: "Staff", email: "staff@saas.test", password: "Passw0rd!x" });
  await q("INSERT INTO members (business_id, user_id, name, role) VALUES ($1,$2,'Mgr','manager'), ($1,$3,'Staff','staff')", [v.business.id, mgr.id, staff.id]);
  const { booking } = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: day, startMin: 600, customer: { name: "Cust", phone: "0123334444" }, source: "online" });
  await notifyVenue(booking.id, "booked");
  const sent = async () => (await q<any>("SELECT recipient FROM messages WHERE business_id = $1 AND kind LIKE 'venue_%' ORDER BY recipient", [v.business.id])).map((m) => m.recipient);
  assert.deepEqual(await sent(), ["mgr@saas.test", v.user.email].sort(), "staff are not emailed");
  await q("UPDATE outlets SET notify_email = false WHERE id = $1", [v.outlet.id]);
  await notifyVenue(booking.id, "cancelled");
  assert.equal((await sent()).length, 2, "nothing more once alerts are off");
});

test("rate counting does not add a hit, limiting does", async () => {
  assert.equal(await rateCount("probe:x", 60), 0);
  assert.equal(await rateCount("probe:x", 60), 0);
  assert.equal(await rateLimit("probe:x", 2, 60), true);
  assert.equal(await rateLimit("probe:x", 2, 60), true);
  assert.equal(await rateLimit("probe:x", 2, 60), false);
  assert.equal(await rateCount("probe:x", 60), 2);
});
