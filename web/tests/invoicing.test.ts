import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { q, q1 } from "../lib/db";
import { agedReceivables, balanceOf, createCreditNote, createManualInvoice, displayStatus, emailInvoiceDocument, InvoiceError, invoiceTotals, loadInvoice, overdueInvoices, recordInvoicePayment, statementFor, voidInvoice } from "../lib/invoicing";
import { createBusiness } from "../lib/onboarding";
import { createInvoice } from "../lib/payments";
import { addDays, myNow } from "../lib/util";

const today = myNow().date;
const month = myNow().month.replace("-", "");

async function setup(name: string) {
  const user = await createUser({ name: "Owner", email: `${name}@example.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan: "pro" });
  return { user, business, outlet };
}

const code = (c: string) => (e: any) => e instanceof InvoiceError && e.code === c;

function make(x: { business: any; outlet: any }, cents = 10000, extra: Record<string, unknown> = {}) {
  return createManualInvoice({ businessId: x.business.id, outletId: x.outlet.id, customer: { name: "Siti Clubs", phone: "0127770001", email: "siti@example.test" }, lines: [{ name: "Court hire", qty: 1, cents }], ...extra });
}

test("totals add up and the discount is clamped", () => {
  const lines = [{ name: "A", qty: 2, cents: 1500 }, { name: "B", qty: 1, cents: 250 }];
  assert.deepEqual(invoiceTotals(lines, 0), { subtotal: 3250, discount: 0, total: 3250 });
  assert.deepEqual(invoiceTotals(lines, 250), { subtotal: 3250, discount: 250, total: 3000 });
  assert.deepEqual(invoiceTotals(lines, 99999), { subtotal: 3250, discount: 3250, total: 0 }, "never more than the subtotal");
  assert.deepEqual(invoiceTotals(lines, -500), { subtotal: 3250, discount: 0, total: 3250 }, "never negative");
  assert.deepEqual(invoiceTotals(lines, Number.NaN), { subtotal: 3250, discount: 0, total: 3250 });
  assert.deepEqual(invoiceTotals([], 100), { subtotal: 0, discount: 0, total: 0 });
});

test("a manual invoice starts unpaid, with terms, discount and a customer record", async () => {
  const x = await setup("inv-create");
  await q("UPDATE businesses SET invoice_terms_days = 7 WHERE id = $1", [x.business.id]);
  const inv = await createManualInvoice({
    businessId: x.business.id,
    outletId: x.outlet.id,
    customer: { name: "Siti Clubs", phone: "012-777 0001", email: "Siti@Example.test" },
    lines: [{ name: "Court hire", qty: 3, cents: 4000 }, { name: "Shuttles", qty: 2, cents: 1550 }, { name: "  ", qty: 1, cents: 100 }],
    discountCents: 1100,
    notes: "March league",
    billAddress: "1 Jalan Satu",
  });
  assert.equal(inv.kind, "invoice");
  assert.equal(inv.status, "unpaid");
  assert.equal(inv.paid_cents, 0);
  assert.equal(inv.total_cents, 14000);
  assert.equal(inv.discount_cents, 1100);
  assert.equal(inv.lines.length, 2, "blank lines are dropped");
  assert.equal(inv.date, today);
  assert.equal(inv.due_date, addDays(today, 7));
  assert.equal(inv.bill_to, "Siti Clubs");
  assert.equal(inv.email, "siti@example.test");
  const cust = await q<any>("SELECT * FROM customers WHERE business_id = $1", [x.business.id]);
  assert.equal(cust.length, 1);
  assert.equal(cust[0].phone, "60127770001");
  // an existing customer by id, and the same phone again, both reuse the record
  const again = await createManualInvoice({ businessId: x.business.id, outletId: x.outlet.id, customerId: cust[0].id, lines: [{ name: "X", qty: 1, cents: 500 }], dueDate: addDays(today, 30) });
  assert.equal(again.customer_id, cust[0].id);
  assert.equal(again.due_date, addDays(today, 30));
  await make(x);
  assert.equal((await q("SELECT 1 FROM customers WHERE business_id = $1", [x.business.id])).length, 1);

  const bad = (over: Record<string, unknown>) => createManualInvoice({ businessId: x.business.id, outletId: x.outlet.id, customerId: cust[0].id, lines: [{ name: "X", qty: 1, cents: 500 }], ...over } as any);
  await assert.rejects(bad({ lines: [] }), code("LINES"));
  await assert.rejects(bad({ lines: Array.from({ length: 31 }, (_, i) => ({ name: `L${i}`, qty: 1, cents: 100 })) }), code("LINES"));
  await assert.rejects(bad({ lines: [{ name: "X", qty: 0, cents: 500 }] }), code("QTY"));
  await assert.rejects(bad({ lines: [{ name: "X", qty: 1000, cents: 500 }] }), code("QTY"));
  await assert.rejects(bad({ lines: [{ name: "X", qty: 1.5, cents: 500 }] }), code("QTY"));
  await assert.rejects(bad({ lines: [{ name: "X", qty: 1, cents: -1 }] }), code("PRICE"));
  await assert.rejects(bad({ lines: [{ name: "X", qty: 1, cents: 0 }] }), code("TOTAL"));
  await assert.rejects(bad({ discountCents: 500 }), code("TOTAL"), "a discount cannot bring the total to zero");
  await assert.rejects(bad({ dueDate: addDays(today, -1) }), code("DUE"));
  await assert.rejects(bad({ dueDate: "soon" }), code("DUE"));
  await assert.rejects(bad({ customerId: null, customer: { name: " " } }), code("CUSTOMER"));
});

test("manual invoices and automatic receipts share one number sequence, credit notes have their own", async () => {
  const x = await setup("inv-seq");
  const short = x.business.id.slice(0, 4).toUpperCase();
  const receipt = await createInvoice({ query: q }, { businessId: x.business.id, outletId: x.outlet.id, billTo: "Walk-in", email: "", lines: [{ name: "Drink", qty: 1, cents: 500 }], paidCents: 500 });
  const manual = await make(x);
  const receipt2 = await createInvoice({ query: q }, { businessId: x.business.id, outletId: x.outlet.id, billTo: "Walk-in", email: "", lines: [{ name: "Drink", qty: 1, cents: 500 }], paidCents: 500 });
  assert.equal(receipt.number, `INV-${short}-${month}-0001`);
  assert.equal(manual.number, `INV-${short}-${month}-0002`);
  assert.equal(receipt2.number, `INV-${short}-${month}-0003`);
  assert.equal(receipt.kind, "receipt", "automatic receipts are untouched");
  assert.equal(receipt.status, "paid");
  await recordInvoicePayment(manual.id, x.business.id, { amountCents: 10000, method: "cash" });
  const cn = await createCreditNote(manual.id, x.business.id, { amountCents: 1000, reason: "Goodwill" });
  assert.equal(cn.number, `CN-${short}-${month}-0001`);
  assert.equal((await make(x)).number, `INV-${short}-${month}-0004`, "a credit note does not use up an invoice number");
  // receipts are read-only documents
  await assert.rejects(recordInvoicePayment(receipt.id, x.business.id, { amountCents: 100, method: "cash" }), code("KIND"));
  await assert.rejects(voidInvoice(receipt.id, x.business.id), code("KIND"));
  await assert.rejects(createCreditNote(receipt.id, x.business.id, { amountCents: 100, reason: "x" }), code("KIND"));
});

test("part payment, then full payment, and overpayment is refused", async () => {
  const x = await setup("inv-pay");
  const inv = await make(x, 10000);
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 10001, method: "cash" }), code("OVERPAY"));
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 0, method: "cash" }), code("AMOUNT"));
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 10.5, method: "cash" }), code("AMOUNT"));
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 100, method: "cheque" }), code("METHOD"));
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 100, method: "cash", date: addDays(today, 1) }), code("DATE"));
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 100, method: "cash", date: addDays(today, -1) }), code("DATE"));
  assert.equal((await q("SELECT 1 FROM payments WHERE invoice_id = $1", [inv.id])).length, 0, "refused payments leave no row");

  const a = await recordInvoicePayment(inv.id, x.business.id, { amountCents: 4000, method: "duitnow_qr" });
  assert.equal(a.invoice.status, "part_paid");
  assert.equal(a.invoice.paid_cents, 4000);
  assert.equal(a.payment.purpose, "invoice");
  assert.equal(a.payment.provider, "counter");
  assert.equal(a.payment.online, false);
  assert.equal(a.payment.status, "paid");
  assert.equal(a.payment.invoice_id, inv.id);
  assert.equal(a.payment.outlet_id, x.outlet.id);
  assert.equal(a.payment.business_id, x.business.id);
  assert.equal(a.payment.date, today);
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 6001, method: "card" }), code("OVERPAY"));
  const b = await recordInvoicePayment(inv.id, x.business.id, { amountCents: 6000, method: "bank_transfer" });
  assert.equal(b.invoice.status, "paid");
  assert.equal(b.invoice.paid_cents, 10000);
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 1, method: "cash" }), code("PAID"));
  assert.equal((await q1<any>("SELECT COALESCE(SUM(amount_cents),0)::int AS c FROM payments WHERE invoice_id = $1", [inv.id])).c, 10000);
});

test("racing payments cannot take an invoice past its total", async () => {
  const x = await setup("inv-race");
  const inv = await make(x, 10000);
  const results = await Promise.all([1, 2, 3, 4].map(() => recordInvoicePayment(inv.id, x.business.id, { amountCents: 6000, method: "cash" }).then(() => "ok", (e) => e.code)));
  assert.equal(results.filter((r) => r === "ok").length, 1);
  assert.equal(results.filter((r) => r === "OVERPAY").length, 3);
  assert.equal((await q1<any>("SELECT paid_cents FROM invoices WHERE id = $1", [inv.id])).paid_cents, 6000);
});

test("an invoice can be voided only while nothing is paid", async () => {
  const x = await setup("inv-void");
  const paid = await make(x, 5000);
  await recordInvoicePayment(paid.id, x.business.id, { amountCents: 100, method: "cash" });
  await assert.rejects(voidInvoice(paid.id, x.business.id), code("PAID"));
  assert.equal((await q1<any>("SELECT status FROM invoices WHERE id = $1", [paid.id])).status, "part_paid");

  const fresh = await make(x, 5000);
  await assert.rejects(createCreditNote(fresh.id, x.business.id, { amountCents: 100, reason: "x" }), code("UNPAID"), "an unpaid invoice is voided, not credited");
  const v = await voidInvoice(fresh.id, x.business.id);
  assert.equal(v.status, "void");
  assert.ok(v.voided_at);
  await assert.rejects(voidInvoice(fresh.id, x.business.id), code("VOID"));
  await assert.rejects(recordInvoicePayment(fresh.id, x.business.id, { amountCents: 100, method: "cash" }), code("VOID"));
  await assert.rejects(createCreditNote(fresh.id, x.business.id, { amountCents: 100, reason: "x" }), code("VOID"));
  assert.equal(balanceOf(v), 0);
  assert.equal(displayStatus(v), "void");
  assert.equal(await emailInvoiceDocument(fresh.id), false, "a void invoice is never emailed");
});

test("a credit note points at the original, has a negative total and moves no money", async () => {
  const x = await setup("inv-credit");
  const inv = await make(x, 10000);
  await recordInvoicePayment(inv.id, x.business.id, { amountCents: 6000, method: "cash" });
  await assert.rejects(createCreditNote(inv.id, x.business.id, { amountCents: 0, reason: "x" }), code("AMOUNT"));
  await assert.rejects(createCreditNote(inv.id, x.business.id, { amountCents: 100, reason: "  " }), code("REASON"));
  await assert.rejects(createCreditNote(inv.id, x.business.id, { amountCents: 10001, reason: "x" }), code("OVER_CREDIT"));
  const cn = await createCreditNote(inv.id, x.business.id, { amountCents: 1500, reason: "One session cancelled" });
  assert.equal(cn.kind, "credit");
  assert.equal(cn.ref_invoice_id, inv.id);
  assert.equal(cn.total_cents, -1500);
  assert.equal(cn.paid_cents, 0);
  assert.equal(cn.customer_id, inv.customer_id);
  assert.equal(cn.business_id, x.business.id);
  assert.equal(cn.outlet_id, x.outlet.id);
  assert.match(cn.lines[0].name, new RegExp(inv.number));
  assert.equal((await q("SELECT 1 FROM payments WHERE invoice_id = ANY($1)", [[inv.id, cn.id]])).length, 1, "no payment or refund row is created");
  // the original keeps its own figures; the balance owed drops by the credit
  let row = await loadInvoice(inv.id, x.business.id);
  assert.equal(row.total_cents, 10000);
  assert.equal(row.paid_cents, 6000);
  assert.equal(row.credited_cents, 1500);
  assert.equal(row.status, "part_paid");
  assert.equal(balanceOf(row), 2500);
  await assert.rejects(recordInvoicePayment(inv.id, x.business.id, { amountCents: 2501, method: "cash" }), code("OVERPAY"));
  await assert.rejects(voidInvoice(inv.id, x.business.id), code("PAID"));
  // crediting the rest of the balance settles it
  await createCreditNote(inv.id, x.business.id, { amountCents: 2500, reason: "Rest waived" });
  row = await loadInvoice(inv.id, x.business.id);
  assert.equal(row.status, "paid");
  assert.equal(balanceOf(row), 0);
  await assert.rejects(createCreditNote(inv.id, x.business.id, { amountCents: 6001, reason: "x" }), code("OVER_CREDIT"), "credits never exceed the invoice total");
  // a credit note itself cannot be paid, voided or credited
  await assert.rejects(recordInvoicePayment(cn.id, x.business.id, { amountCents: 100, method: "cash" }), code("KIND"));
  await assert.rejects(voidInvoice(cn.id, x.business.id), code("KIND"));
  await assert.rejects(createCreditNote(cn.id, x.business.id, { amountCents: 100, reason: "x" }), code("KIND"));
  assert.equal(displayStatus(cn), "credit");
  assert.equal((await loadInvoice(cn.id)).ref_number, inv.number);
});

test("a statement shows a running balance with an opening balance", async () => {
  const x = await setup("inv-stmt");
  const a = await make(x, 10000);
  const cust = a.customer_id;
  // an older invoice with an older payment, to give an opening balance
  const old = await make(x, 5000);
  await q("UPDATE invoices SET date = $2, due_date = $2 WHERE id = $1", [old.id, addDays(today, -40)]);
  await recordInvoicePayment(old.id, x.business.id, { amountCents: 2000, method: "cash", date: addDays(today, -35) });
  await recordInvoicePayment(a.id, x.business.id, { amountCents: 4000, method: "bank_transfer" });
  const cn = await createCreditNote(a.id, x.business.id, { amountCents: 1000, reason: "Discount agreed" });
  const dead = await make(x, 7700);
  await voidInvoice(dead.id, x.business.id);
  // an automatic receipt for the same customer stays out of the statement
  await createInvoice({ query: q }, { businessId: x.business.id, outletId: x.outlet.id, customerId: cust, billTo: "Siti Clubs", email: "", lines: [{ name: "Drink", qty: 1, cents: 500 }], paidCents: 500 });

  const st = await statementFor(cust, x.business.id, addDays(today, -7), today);
  assert.equal(st.openingCents, 3000, "5000 invoiced less 2000 paid before the period");
  assert.deepEqual(st.rows.map((r) => [r.type, r.ref, r.amountCents, r.balanceCents]), [
    ["invoice", a.number, 10000, 13000],
    ["payment", a.number, -4000, 9000],
    ["credit", cn.number, -1000, 8000],
  ]);
  assert.equal(st.invoicedCents, 10000);
  assert.equal(st.paidCents, 4000);
  assert.equal(st.creditedCents, 1000);
  assert.equal(st.closingCents, 8000);

  const all = await statementFor(cust, x.business.id, addDays(today, -60), today);
  assert.equal(all.openingCents, 0);
  assert.deepEqual(all.rows.map((r) => r.balanceCents), [5000, 3000, 13000, 9000, 8000]);
  assert.equal(all.closingCents, 8000);
  const before = await statementFor(cust, x.business.id, addDays(today, -60), addDays(today, -36));
  assert.equal(before.closingCents, 5000, "nothing after the end date is counted");
  await assert.rejects(statementFor(cust, x.business.id, today, addDays(today, -1)), code("DATE"));
  // limited to another outlet, the account is empty
  const none = await statementFor(cust, x.business.id, addDays(today, -60), today, ["no-such-outlet"]);
  assert.equal(none.rows.length, 0);
  assert.equal(none.closingCents, 0);
});

test("aged receivables fall into the right buckets", async () => {
  const x = await setup("inv-aged");
  const due = async (cents: number, daysAgo: number) => {
    const inv = await make(x, cents);
    await q("UPDATE invoices SET date = $2, due_date = $3 WHERE id = $1", [inv.id, addDays(today, -daysAgo - 5), addDays(today, -daysAgo)]);
    return inv;
  };
  await due(1000, -3); // due in 3 days
  await due(1100, 0); // due today: not overdue yet
  await due(2000, 1);
  await due(2100, 30);
  await due(3000, 31);
  await due(3100, 60);
  const oldest = await due(4000, 61);
  await recordInvoicePayment(oldest.id, x.business.id, { amountCents: 1500, method: "cash" });
  const settled = await due(9000, 90);
  await recordInvoicePayment(settled.id, x.business.id, { amountCents: 9000, method: "cash" });
  await voidInvoice((await due(8000, 45)).id, x.business.id);
  await createInvoice({ query: q }, { businessId: x.business.id, outletId: x.outlet.id, billTo: "Deposit", email: "", lines: [{ name: "Court", qty: 1, cents: 5000 }], paidCents: 2500 });

  const aged = await agedReceivables(x.business.id, [x.outlet.id]);
  assert.deepEqual([aged.buckets.current.cents, aged.buckets.current.count], [2100, 2]);
  assert.deepEqual([aged.buckets.d1_30.cents, aged.buckets.d1_30.count], [4100, 2]);
  assert.deepEqual([aged.buckets.d31_60.cents, aged.buckets.d31_60.count], [6100, 2]);
  assert.deepEqual([aged.buckets.d60_plus.cents, aged.buckets.d60_plus.count], [2500, 1], "the part-paid balance, not the full total");
  assert.equal(aged.totalCents, 14800);
  assert.equal(aged.overdueCents, 12700);
  assert.equal(aged.count, 7);
  assert.equal((await agedReceivables(x.business.id, [])).totalCents, 0, "no outlets, nothing shown");

  const chase = (await overdueInvoices(1000)).filter((r) => r.business_id === x.business.id);
  assert.equal(chase.length, 5, "only invoices past their due date with a balance");
  assert.ok(chase.every((r) => r.customer_email === "siti@example.test" && r.balance_cents > 0 && r.days_overdue >= 1));
  assert.equal(chase.find((r) => r.id === oldest.id)!.balance_cents, 2500);
  assert.equal(displayStatus(await loadInvoice(oldest.id)), "overdue");
});

test("another business cannot read, pay, void or credit an invoice", async () => {
  const mine = await setup("inv-mine");
  const theirs = await setup("inv-theirs");
  const inv = await make(mine, 10000);
  const paid = await make(mine, 10000);
  await recordInvoicePayment(paid.id, mine.business.id, { amountCents: 10000, method: "cash" });

  assert.equal(await loadInvoice(inv.id, theirs.business.id), null);
  assert.equal(await loadInvoice(inv.id, mine.business.id, [theirs.outlet.id]), null, "an outlet the person cannot see");
  assert.ok(await loadInvoice(inv.id, mine.business.id, [mine.outlet.id]));
  await assert.rejects(recordInvoicePayment(inv.id, theirs.business.id, { amountCents: 100, method: "cash" }), code("NOT_FOUND"));
  await assert.rejects(voidInvoice(inv.id, theirs.business.id), code("NOT_FOUND"));
  await assert.rejects(createCreditNote(paid.id, theirs.business.id, { amountCents: 100, reason: "x" }), code("NOT_FOUND"));
  await assert.rejects(statementFor(inv.customer_id, theirs.business.id, addDays(today, -30), today), code("NOT_FOUND"));
  assert.equal((await agedReceivables(theirs.business.id, [mine.outlet.id])).totalCents, 0);
  assert.equal((await agedReceivables(theirs.business.id, [theirs.outlet.id])).totalCents, 0);
  // their outlet or their customer cannot be put on my invoice
  await assert.rejects(createManualInvoice({ businessId: mine.business.id, outletId: theirs.outlet.id, customer: { name: "X" }, lines: [{ name: "X", qty: 1, cents: 100 }] }), code("NOT_FOUND"));
  await assert.rejects(createManualInvoice({ businessId: theirs.business.id, outletId: theirs.outlet.id, customerId: inv.customer_id, lines: [{ name: "X", qty: 1, cents: 100 }] }), code("CUSTOMER"));
  // nothing changed on the real invoices
  const after = await q1<any>("SELECT status, paid_cents FROM invoices WHERE id = $1", [inv.id]);
  assert.deepEqual([after.status, after.paid_cents], ["unpaid", 0]);
  assert.equal((await q("SELECT 1 FROM invoices WHERE ref_invoice_id = $1", [paid.id])).length, 0);
  assert.equal((await q("SELECT 1 FROM payments WHERE invoice_id = $1", [inv.id])).length, 0);
});
