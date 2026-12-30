import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { autopayOn, chargeInvoice, confirmAutopay, gateway, startAutopay, stopAutopay } from "../lib/autopay";
import { raiseInvoice, runBilling } from "../lib/billing";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { renewalEmails } from "../lib/renewals";
import { addDays, myNow } from "../lib/util";

let n = 0;
const owner = async () => createUser({ name: "Owner", email: `ar${++n}@autorenew.test`, password: "Passw0rd!x" });
const biz = async (id: string) => (await q1<any>("SELECT * FROM businesses WHERE id = $1", [id]))!;
const mails = async (id: string, kind: string) => (await q<any>("SELECT * FROM messages WHERE business_id = $1 AND kind = $2", [id, kind])).length;

/** A paid-up business whose period has just ended, ready for the billing job. */
async function expired(name: string, user: any) {
  const { business } = await createBusiness(user, { name, industry: "barber", plan: "pro", mode: "trial" });
  await q("UPDATE businesses SET status = 'active', trial_ends_at = NULL, current_period_end = now() - interval '1 minute' WHERE id = $1", [business.id]);
  return biz(business.id);
}

// The gateway is replaced, so no test calls HitPay.
const calls: { charge: [string, number][]; cancel: string[] } = { charge: [], cancel: [] };
let saved: { brand: string; last4: string } | null = { brand: "visa", last4: "4242" };
let approve = true;
gateway.create = async (i) => ({ id: `rb_${i.reference.slice(0, 8)}`, url: "https://pay.example/save" });
gateway.card = async () => saved;
gateway.charge = async (id, cents) => { calls.charge.push([id, cents]); if (!approve) return { ok: false, paymentId: "", status: "failed" }; return { ok: true, paymentId: "pay_1", status: "succeeded" }; };
gateway.cancel = async (id) => { calls.cancel.push(id); };

test("auto-renew is off until the gateway confirms a saved card", async () => {
  const user = await owner();
  const { business } = await createBusiness(user, { name: "Card Later", industry: "salon", mode: "trial" });
  const url = await startAutopay(business, user);
  assert.equal(url, "https://pay.example/save");
  let b = await biz(business.id);
  assert.equal(b.autopay_status, "pending");
  assert.equal(autopayOn(b), false);
  saved = null;
  b = await confirmAutopay(business.id);
  assert.equal(autopayOn(b), false, "leaving the card page without saving switches nothing on");
  saved = { brand: "visa", last4: "4242" };
  b = await confirmAutopay(business.id);
  assert.equal(autopayOn(b), true);
  assert.equal(b.autopay_card, "visa ending 4242");
});

test("with auto-renew on, the renewal invoice is paid from the card and the next period starts", async () => {
  const user = await owner();
  const b0 = await expired("Auto Barber", user);
  await startAutopay(b0, user);
  await confirmAutopay(b0.id);
  calls.charge.length = 0; approve = true;
  await runBilling();
  const b = await biz(b0.id);
  assert.equal(b.status, "active");
  assert.ok(new Date(b.current_period_end) > new Date());
  const inv = (await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [b.id]))!;
  assert.equal(inv.status, "paid");
  assert.deepEqual(calls.charge.filter((c) => c[0] === b.autopay_id), [[b.autopay_id, 149_00]]);
  const pay = (await q1<any>("SELECT * FROM payments WHERE sub_invoice_id = $1", [inv.id]))!;
  assert.equal(pay.status, "paid");
  assert.equal(pay.method, "card");
  assert.equal(await mails(b.id, "subscription_receipt"), 1, "the owner gets a receipt");
  await runBilling();
  assert.equal(calls.charge.filter((c) => c[0] === b.autopay_id).length, 1, "the job running again charges nothing more");
});

test("a declined card takes nothing, is tried once, and leaves the invoice to be paid by hand", async () => {
  const user = await owner();
  const b0 = await expired("Declined Gym", user);
  await startAutopay(b0, user);
  await confirmAutopay(b0.id);
  calls.charge.length = 0; approve = false;
  await runBilling();
  let b = await biz(b0.id);
  assert.equal(b.status, "past_due");
  assert.equal(b.autopay_status, "failed");
  const inv = (await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1", [b.id]))!;
  assert.equal(inv.status, "due");
  assert.equal((await q1<any>("SELECT status FROM payments WHERE sub_invoice_id = $1", [inv.id]))!.status, "failed");
  assert.equal(await mails(b.id, "autopay_failed"), 1);
  approve = true;
  assert.equal(await chargeInvoice(inv.id), "skipped", "the same invoice is never charged a second time");
  await runBilling();
  assert.equal(calls.charge.filter((c) => c[0] === b.autopay_id).length, 1);
  b = await biz(b0.id);
  assert.equal(b.status, "past_due", "it stays open for the owner to pay");
});

test("with auto-renew off nothing is charged, and switching it off drops the card", async () => {
  const user = await owner();
  const b0 = await expired("Manual Spa", user);
  calls.charge.length = 0; approve = true;
  await runBilling();
  assert.equal((await biz(b0.id)).status, "past_due");
  assert.equal(calls.charge.length, 0);

  const b1 = await expired("Stops Auto", await owner());
  await startAutopay(b1, user);
  await confirmAutopay(b1.id);
  const id = (await biz(b1.id)).autopay_id;
  await stopAutopay(b1.id);
  assert.ok(calls.cancel.includes(id));
  const b = await biz(b1.id);
  assert.equal(b.autopay_id, null);
  assert.equal(autopayOn(b), false);
  await runBilling();
  assert.equal(calls.charge.length, 0);
});

test("an early exit fee is never taken from the card", async () => {
  const user = await owner();
  const { business } = await createBusiness(user, { name: "Exit Fee", industry: "spa", mode: "trial" });
  await startAutopay(business, user);
  await confirmAutopay(business.id);
  const inv = (await q1<any>("INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, total_cents, due_date) VALUES ('BKL-EXIT-1',$1,$2,$2,'exit',14900,14900,$3) RETURNING *", [business.id, myNow().date, addDays(myNow().date, 7)]))!;
  calls.charge.length = 0;
  assert.equal(await chargeInvoice(inv.id), "skipped");
  assert.equal(calls.charge.length, 0);
});

test("renewal emails: ahead of renewal, invoice ready, reminder, last day and paused, each sent once", async () => {
  const user = await owner();
  const { business } = await createBusiness(user, { name: "Mail & Co", industry: "barber", plan: "starter", mode: "trial" });
  const id = business.id;
  await q("UPDATE businesses SET status = 'active', trial_ends_at = NULL, current_period_end = now() + interval '2 days' WHERE id = $1", [id]);
  await renewalEmails();
  await renewalEmails();
  assert.equal(await mails(id, "renewal_soon"), 1);
  const soon = (await q1<any>("SELECT * FROM messages WHERE business_id = $1 AND kind = 'renewal_soon'", [id]))!;
  assert.ok(soon.body.startsWith("Mail & Co renews on"), "the subject is plain text, with no HTML escaping");

  await q("UPDATE businesses SET current_period_end = now() - interval '1 minute' WHERE id = $1", [id]);
  await runBilling();
  await renewalEmails();
  await renewalEmails();
  assert.equal(await mails(id, "invoice_ready"), 1);
  assert.equal(await mails(id, "invoice_reminder"), 0, "no reminder on the day the invoice is raised");

  const today = myNow().date;
  await q("UPDATE sub_invoices SET due_date = $2 WHERE business_id = $1", [id, addDays(today, 3)]);
  await renewalEmails();
  await renewalEmails();
  assert.equal(await mails(id, "invoice_reminder"), 1);

  await q("UPDATE sub_invoices SET due_date = $2 WHERE business_id = $1", [id, today]);
  await renewalEmails();
  await renewalEmails();
  assert.equal(await mails(id, "invoice_last_day"), 1);

  await q("UPDATE sub_invoices SET due_date = $2 WHERE business_id = $1", [id, addDays(today, -1)]);
  await runBilling();
  assert.equal((await biz(id)).status, "suspended");
  await renewalEmails();
  await renewalEmails();
  assert.equal(await mails(id, "invoice_paused"), 1);

  // Once paid, nothing more is sent.
  await q("UPDATE sub_invoices SET status = 'paid' WHERE business_id = $1", [id]);
  const before = (await q<any>("SELECT 1 FROM messages WHERE business_id = $1", [id])).length;
  await renewalEmails();
  assert.equal((await q<any>("SELECT 1 FROM messages WHERE business_id = $1", [id])).length, before);
});

test("ahead of renewal, an owner with auto-renew on is also emailed", async () => {
  const user = await owner();
  const { business } = await createBusiness(user, { name: "Told First", industry: "gym", plan: "pro", mode: "trial" });
  await startAutopay(business, user);
  await confirmAutopay(business.id);
  await q("UPDATE businesses SET status = 'active', trial_ends_at = NULL, current_period_end = now() + interval '1 day' WHERE id = $1", [business.id]);
  await renewalEmails();
  const m = (await q1<any>("SELECT * FROM messages WHERE business_id = $1 AND kind = 'renewal_soon'", [business.id]))!;
  assert.match(m.body, /^Told First renews on /);
  void raiseInvoice;
});
