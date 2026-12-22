import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { runBilling } from "../lib/billing";
import { BookingError, createBooking } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { enrolLaunch, exitFeeCents, exitLaunchEarly, LaunchFull, launchState, leaveLaunch, monthsLeft, runLaunchLifecycle, setSetting, waiveExitFee } from "../lib/launch";
import { type Category, createBusiness } from "../lib/onboarding";
import { settlePayment } from "../lib/payments";
import { commissionTerms, hasFeature, planPriceCents, staffLimit } from "../lib/plans";
import { listVenues } from "../lib/public";
import { addDays, myNow, seal } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);
let n = 0;

async function venue(category: Category = "sports", enrol = true) {
  const tag = `l${++n}`;
  const user = await createUser({ name: "Owner", email: `${tag}@launch.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${tag} Venue`, category, units: 2 });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  const b = enrol ? await enrolLaunch({ businessId: business.id, category, signerName: "Owner Name", signerEmail: user.email, userId: user.id, ip: "1.2.3.4" }) : business;
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business: b, outlet: (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]))!, service: service! };
}

async function connect(outletId: string) {
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outletId, seal("k"), seal("s")]);
  return (await q1<any>("SELECT * FROM outlets WHERE id = $1", [outletId]))!;
}

async function payOnline(v: Awaited<ReturnType<typeof venue>>, outlet: any, startMin: number, date = tomorrow) {
  const { booking } = await createBooking({ outlet, business: v.business, serviceId: v.service.id, date, startMin, customer: { name: "C", email: "c@launch.test" }, source: "online" });
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, booking_id, amount_cents, online, date) VALUES ($1,$2,$3,$4,true,$5) RETURNING *", [v.business.id, outlet.id, booking.id, booking.deposit_cents, myNow().date]))[0];
  await settlePayment(pay.id, "p", "duitnow");
  return { booking, pay };
}

test("launch terms: RM0 subscription, Pro features, 5% with no cap, signed agreement on record", async () => {
  const v = await venue("sports");
  assert.equal(v.business.plan, "launch");
  assert.equal(v.business.status, "active");
  assert.equal(planPriceCents(v.business), 0);
  assert.deepEqual(commissionTerms(v.business), { pct: 5, capCents: null });
  assert.deepEqual(commissionTerms({ plan: "pro" }), { pct: 2, capCents: 10000 });
  assert.equal(staffLimit(v.business), null, "unlimited staff, as on Pro");
  for (const f of ["ai", "whatsapp", "boss_whatsapp", "peak_pricing", "staff_commissions", "growth"] as const) assert.equal(hasFeature(v.business, f), true);
  for (const f of ["multi_outlet", "api"] as const) assert.equal(hasFeature(v.business, f), false);
  assert.equal(v.business.next_plan, "pro", "continues on Pro unless the venue chooses otherwise");
  const months = (new Date(v.business.launch_ends_at).getTime() - Date.now()) / (30.44 * 86_400_000);
  assert.ok(months > 11.8 && months < 12.2, "free for 12 months");
  const a = await q1<any>("SELECT * FROM agreements WHERE business_id = $1", [v.business.id]);
  assert.equal(a.signer_name, "Owner Name");
  assert.equal(a.ip, "1.2.3.4");
  assert.match(a.body, /5% of every successful booking paid online, with no cap/);
  assert.match(a.body, /fixed one-year agreement/);
  assert.match(a.body, /early exit fee equal to the Pro subscription of RM149 for each month/);
  assert.match(a.body, /waives this fee where you leave because the BookItLah system was at fault/);
  assert.match(a.body, /Accepted electronically by Owner Name/);
});

test("launch venues take the full price online, and are hidden until online payment is connected", async () => {
  const v = await venue("gaming");
  assert.ok(!(await listVenues({ limit: 60 })).some((x) => x.slug === v.outlet.slug), "hidden without a gateway");
  await assert.rejects(createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "X" }, source: "online" }), (e: any) => e instanceof BookingError);
  const walkIn = await createBooking({ outlet: v.outlet, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 600, customer: { name: "Walk" }, source: "counter" });
  assert.equal(walkIn.booking.status, "confirmed", "walk-ins still work, free of commission");
  const live = await connect(v.outlet.id);
  assert.ok((await listVenues({ limit: 60 })).some((x) => x.slug === v.outlet.slug));
  const { booking } = await createBooking({ outlet: live, business: v.business, serviceId: v.service.id, date: tomorrow, startMin: 660, customer: { name: "On" }, source: "online" });
  assert.equal(booking.status, "pending");
  assert.equal(booking.deposit_cents, booking.price_cents, "paid in full online");
});

test("5% of each online booking with no cap: RM2.00 on RM40, and far past RM100 in a month", async () => {
  const v = await venue("salon");
  const live = await connect(v.outlet.id);
  await q("UPDATE services SET price_cents = 4000 WHERE id = $1", [v.service.id]);
  v.service.price_cents = 4000;
  const first = await payOnline(v, live, 600);
  assert.equal((await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [first.pay.id])).fee_cents, 200);
  await q("UPDATE services SET price_cents = 300000 WHERE id = $1", [v.service.id]);
  const fees: number[] = [];
  for (let i = 0; i < 2; i++) fees.push((await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [(await payOnline(v, live, 720 + i * 60)).pay.id])).fee_cents);
  assert.deepEqual(fees, [15000, 15000], "RM150 each, not stopped at RM100");
});

test("places: 5 per group in round one, 15 in round two, HQ can close sign-ups or override", async () => {
  await setSetting("launch_round", "1");
  await setSetting("launch_open", "1");
  const before = (await launchState()).places.others.taken;
  for (let i = before; i < 5; i++) await venue("barber");
  assert.equal((await launchState()).places.others.left, 0);
  const extra = await venue("other", false);
  const enrol = (override = false) => enrolLaunch({ businessId: extra.business.id, category: "other", signerName: "Late Owner", signerEmail: "", userId: null, ip: "", override });
  await assert.rejects(enrol(), LaunchFull, "barbershops and others share one group");
  assert.equal((await q1<any>("SELECT plan FROM businesses WHERE id = $1", [extra.business.id])).plan, "starter", "a refused venue is left unchanged");
  await setSetting("launch_round", "2");
  assert.equal((await launchState()).places.others.left, 10);
  await setSetting("launch_open", "0");
  await assert.rejects(enrol(), LaunchFull, "closed sign-ups refuse everyone");
  assert.equal((await enrol(true)).plan, "launch", "HQ can still place a venue, such as one promised earlier");
  await setSetting("launch_open", "1");
});

test("commission is invoiced the following month with no subscription line", async () => {
  const v = await venue("sports");
  const lastMonth = addDays(`${myNow().month}-01`, -1).slice(0, 7);
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date, purpose, paid_at) VALUES ($1,$2,8000,true,'paid',$3,'booking',now()) RETURNING id", [v.business.id, v.outlet.id, `${lastMonth}-10`]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,8000,400)", [v.business.id, v.outlet.id, pay.id, lastMonth]);
  await runBilling();
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [v.business.id]);
  assert.equal(inv.plan_cents, 0);
  assert.equal(inv.commission_cents, 400);
  assert.equal(inv.total_cents, 400);
  const sp = (await q<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',400,true,$3) RETURNING id", [v.business.id, inv.id, myNow().date]))[0];
  await settlePayment(sp.id);
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]);
  assert.equal(b.status, "active");
  assert.equal(b.plan, "launch");
  assert.equal(new Date(b.current_period_end).getTime(), new Date(b.launch_ends_at).getTime(), "paying commission does not change the free period");
  await runBilling();
  assert.equal((await q("SELECT 1 FROM sub_invoices WHERE business_id = $1", [v.business.id])).length, 1, "no invoice when nothing is owed");
});

test("reminders at 60 and 30 days, then the switch to the chosen package with 2% capped", async () => {
  const v = await venue("gaming");
  const live = await connect(v.outlet.id);
  const stage = async () => (await q1<any>("SELECT launch_notice FROM businesses WHERE id = $1", [v.business.id])).launch_notice;
  const sent = async () => (await q<any>("SELECT kind FROM messages WHERE business_id = $1 AND kind LIKE 'launch_%' ORDER BY created_at", [v.business.id])).map((m) => m.kind);
  await runLaunchLifecycle();
  assert.equal(await stage(), 0);
  await q("UPDATE businesses SET launch_ends_at = now() + interval '59 days', launch_warned_at = now() WHERE id = $1", [v.business.id]);
  await runLaunchLifecycle();
  await runLaunchLifecycle();
  assert.equal(await stage(), 1);
  await q("UPDATE businesses SET launch_ends_at = now() + interval '29 days' WHERE id = $1", [v.business.id]);
  await runLaunchLifecycle();
  assert.equal(await stage(), 2);
  assert.deepEqual(await sent(), ["launch_notice", "launch_notice"], "each reminder goes once");
  await q("UPDATE businesses SET launch_ends_at = now() - interval '1 hour', next_plan = 'pro' WHERE id = $1", [v.business.id]);
  await runLaunchLifecycle();
  await runBilling();
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]);
  assert.equal(b.plan, "pro");
  assert.equal(b.status, "past_due");
  assert.equal((await q1<any>("SELECT plan_cents FROM sub_invoices WHERE business_id = $1 AND status = 'due'", [v.business.id])).plan_cents, 14900);
  await q("UPDATE services SET price_cents = 4000 WHERE id = $1", [v.service.id]);
  const { pay, booking } = await payOnline({ ...v, business: b }, live, 600);
  assert.equal((await q1<any>("SELECT fee_cents FROM commissions WHERE payment_id = $1", [pay.id])).fee_cents, Math.round(booking.deposit_cents * 0.02), "2% after year one");
  assert.equal(booking.deposit_cents, 2000, "back to the outlet's own deposit setting");
});

test("quiet venues are warned at 45 days, never removed automatically, and can move to a paid package early", async () => {
  const v = await venue("salon");
  await q("UPDATE businesses SET launch_ends_at = launch_ends_at - interval '50 days' WHERE id = $1", [v.business.id]);
  await runLaunchLifecycle();
  await runLaunchLifecycle();
  const warned = await q<any>("SELECT 1 FROM messages WHERE business_id = $1 AND kind = 'launch_inactive'", [v.business.id]);
  assert.equal(warned.length, 1, "one warning, not one a day");
  assert.equal((await q1<any>("SELECT plan FROM businesses WHERE id = $1", [v.business.id])).plan, "launch");
  const taken = (await launchState()).places.salon.taken;
  await leaveLaunch(v.business.id, "starter", "now");
  await runBilling();
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]);
  assert.equal(b.plan, "starter");
  assert.equal((await q1<any>("SELECT plan_cents FROM sub_invoices WHERE business_id = $1 AND status = 'due'", [v.business.id])).plan_cents, 7900);
  assert.equal((await launchState()).places.salon.taken, taken - 1, "the place is free for another venue");
});

test("early exit: RM149 for each month left plus unbilled commission, place freed, paying it does not reopen the account", async () => {
  const end = new Date("2027-12-22T00:00:00Z");
  assert.equal(monthsLeft(end, new Date("2026-12-22T00:00:00Z")), 12);
  assert.equal(exitFeeCents(end, new Date("2026-12-22T00:00:00Z")), 12 * 14900);
  assert.equal(monthsLeft(end, new Date("2027-06-30T00:00:00Z")), 6, "a part month counts as a month");
  assert.equal(exitFeeCents(end, new Date("2027-12-01T00:00:00Z")), 14900);
  assert.equal(exitFeeCents(end, new Date("2028-01-01T00:00:00Z")), 0);

  const v = await venue("gaming");
  await q("UPDATE businesses SET launch_ends_at = now() + interval '100 days' WHERE id = $1", [v.business.id]);
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date, purpose, paid_at) VALUES ($1,$2,10000,true,'paid',$3,'booking',now()) RETURNING id", [v.business.id, v.outlet.id, myNow().date]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,10000,500)", [v.business.id, v.outlet.id, pay.id, myNow().month]);
  const taken = (await launchState()).places.gaming.taken;
  const out = (await exitLaunchEarly(v.business.id))!;
  assert.equal(out.months, 4, "100 days is 4 months, counting the part month");
  assert.equal(out.invoice.plan, "exit");
  assert.equal(out.invoice.plan_cents, 4 * 14900);
  assert.equal(out.invoice.commission_cents, 500);
  assert.equal(out.invoice.total_cents, 4 * 14900 + 500);
  let b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]);
  assert.equal(b.status, "cancelled");
  assert.equal((await launchState()).places.gaming.taken, taken - 1);
  assert.equal(await exitLaunchEarly(v.business.id), null, "cannot be charged twice");
  const sp = (await q<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',$3,true,$4) RETURNING id", [v.business.id, out.invoice.id, out.invoice.total_cents, myNow().date]))[0];
  await settlePayment(sp.id);
  b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [v.business.id]);
  assert.equal(b.status, "cancelled", "paying the exit invoice does not switch the account back on");
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [out.invoice.id])).status, "paid");
});

test("HQ can waive the exit fee: commission stays payable, and an invoice with nothing left is voided", async () => {
  const withCommission = await venue("sports");
  const pay = (await q<any>("INSERT INTO payments (business_id, outlet_id, amount_cents, online, status, date, purpose, paid_at) VALUES ($1,$2,4000,true,'paid',$3,'booking',now()) RETURNING id", [withCommission.business.id, withCommission.outlet.id, myNow().date]))[0];
  await q("INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,4000,200)", [withCommission.business.id, withCommission.outlet.id, pay.id, myNow().month]);
  const a = (await exitLaunchEarly(withCommission.business.id))!;
  assert.equal(a.invoice.plan_cents, 12 * 14900);
  const waived = await waiveExitFee(a.invoice.id);
  assert.equal(waived.plan_cents, 0);
  assert.equal(waived.total_cents, 200);
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [a.invoice.id])).status, "due");
  const clean = await venue("salon");
  const c = (await exitLaunchEarly(clean.business.id))!;
  await waiveExitFee(c.invoice.id);
  assert.equal((await q1<any>("SELECT status FROM sub_invoices WHERE id = $1", [c.invoice.id])).status, "void");
  assert.equal(await waiveExitFee(c.invoice.id), null);
});
