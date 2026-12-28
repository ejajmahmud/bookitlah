import { nextNumber, upsertCustomer } from "@/lib/booking";
import { q, q1, tx, type Queryable } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { addDays, appUrl, escapeHtml, fmtDate, isDate, myNow, rm } from "@/lib/util";

/**
 * Manual invoicing: invoices a manager raises by hand, the payments recorded against them, credit notes,
 * statements of account and aged receivables.
 *
 * Automatic receipts (kind 'receipt') are created by lib/payments.ts for paid bookings and counter sales.
 * They are read-only here: nothing in this file changes them.
 */

export interface InvoiceLine {
  name: string;
  qty: number;
  cents: number;
}

export const INVOICE_METHODS = ["cash", "duitnow_qr", "card", "bank_transfer"] as const;
export type InvoiceMethod = (typeof INVOICE_METHODS)[number];
export const METHOD_LABEL: Record<string, string> = { cash: "Cash", duitnow_qr: "DuitNow QR", card: "Card", bank_transfer: "Bank transfer" };

export const MAX_LINES = 30;
export const MAX_QTY = 999;
const MAX_UNIT_CENTS = 100_000_000; // RM1,000,000 a unit
const MAX_TOTAL_CENTS = 2_000_000_000; // keeps totals inside a 32-bit column

export class InvoiceError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Subtotal, discount (never below zero or above the subtotal) and total, all in sen. */
export function invoiceTotals(lines: InvoiceLine[], discountCents = 0) {
  const subtotal = lines.reduce((s, l) => s + Math.round(Number(l.qty) || 0) * Math.round(Number(l.cents) || 0), 0);
  const wanted = Number.isFinite(Number(discountCents)) ? Math.round(Number(discountCents)) : 0;
  const discount = Math.min(Math.max(0, wanted), Math.max(0, subtotal));
  return { subtotal, discount, total: subtotal - discount };
}

/** What is still owed on a document, after payments and credit notes. Never negative. */
export function balanceOf(inv: { total_cents: number; paid_cents: number; credited_cents?: number; kind?: string; status?: string }) {
  if (inv.kind === "credit" || inv.status === "void") return 0;
  return Math.max(0, inv.total_cents - inv.paid_cents - (inv.credited_cents ?? 0));
}

/**
 * The status to show for a document. Receipts made before invoicing existed, or for a deposit, can carry a stored
 * status that does not match their amounts, so theirs is always worked out from the figures.
 */
export function displayStatus(inv: { kind?: string; status?: string; total_cents: number; paid_cents: number; credited_cents?: number; due_date?: string | null }, today = myNow().date) {
  if (inv.kind === "credit") return "credit";
  if (inv.status === "void") return "void";
  const balance = balanceOf(inv);
  if (balance <= 0) return "paid";
  if (inv.kind === "invoice" && inv.due_date && inv.due_date < today) return "overdue";
  return inv.paid_cents > 0 || (inv.credited_cents ?? 0) > 0 ? "part_paid" : "unpaid";
}

export const STATUS_LABEL: Record<string, string> = { paid: "Paid", part_paid: "Part paid", unpaid: "Unpaid", overdue: "Overdue", void: "Void", credit: "Credit note" };
export const STATUS_TONE: Record<string, string> = { paid: "green", part_paid: "amber", unpaid: "blue", overdue: "red", void: "zinc", credit: "zinc" };
export const KIND_LABEL: Record<string, string> = { receipt: "Receipt", invoice: "Invoice", credit: "Credit note" };

const CREDITED = "(SELECT COALESCE(SUM(-c.total_cents),0)::int FROM invoices c WHERE c.ref_invoice_id = i.id AND c.kind = 'credit' AND c.status <> 'void')";
/** Column list for reading documents: every invoice column plus `credited_cents`. Alias the table as `i`. */
export const INVOICE_COLS = `i.*, ${CREDITED} AS credited_cents`;

function cleanLines(raw: InvoiceLine[]) {
  if (!Array.isArray(raw)) throw new InvoiceError("LINES", "Add at least one line item.");
  const lines = raw
    .map((l) => ({ name: String(l?.name ?? "").trim().slice(0, 200), qty: Number(l?.qty), cents: Number(l?.cents) }))
    .filter((l) => l.name);
  if (lines.length < 1) throw new InvoiceError("LINES", "Add at least one line item.");
  if (lines.length > MAX_LINES) throw new InvoiceError("LINES", `An invoice can have up to ${MAX_LINES} line items.`);
  for (const l of lines) {
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > MAX_QTY) throw new InvoiceError("QTY", `Quantity for "${l.name}" must be between 1 and ${MAX_QTY}.`);
    if (!Number.isInteger(l.cents) || l.cents < 0 || l.cents > MAX_UNIT_CENTS) throw new InvoiceError("PRICE", `Enter a valid price for "${l.name}".`);
  }
  return lines;
}

export interface ManualInvoiceInput {
  businessId: string;
  outletId: string;
  /** An existing customer of this business. */
  customerId?: string | null;
  /** Or a new or returning customer, matched by phone then email. */
  customer?: { name: string; phone?: string; email?: string };
  lines: InvoiceLine[];
  discountCents?: number;
  notes?: string;
  billAddress?: string;
  /** Defaults to today plus the business's payment terms. */
  dueDate?: string;
}

/** A manager raises an invoice by hand. It starts unpaid. */
export async function createManualInvoice(input: ManualInvoiceInput) {
  const lines = cleanLines(input.lines);
  const { subtotal, discount, total } = invoiceTotals(lines, input.discountCents ?? 0);
  if (subtotal > MAX_TOTAL_CENTS) throw new InvoiceError("TOTAL", "The invoice total is too large.");
  if (total <= 0) throw new InvoiceError("TOTAL", "The invoice total must be more than zero.");
  const today = myNow().date;
  if (input.dueDate && !isDate(input.dueDate)) throw new InvoiceError("DUE", "Enter a valid due date.");
  if (input.dueDate && input.dueDate < today) throw new InvoiceError("DUE", "The due date cannot be in the past.");

  return tx(async (db) => {
    const business = (await db.query<any>("SELECT id, invoice_terms_days FROM businesses WHERE id = $1", [input.businessId]))[0];
    const outlet = (await db.query<any>("SELECT id FROM outlets WHERE id = $1 AND business_id = $2", [input.outletId, input.businessId]))[0];
    if (!business || !outlet) throw new InvoiceError("NOT_FOUND", "Outlet not found.");

    let customer: any = null;
    if (input.customerId) {
      customer = (await db.query<any>("SELECT * FROM customers WHERE id = $1 AND business_id = $2", [input.customerId, input.businessId]))[0];
      if (!customer) throw new InvoiceError("CUSTOMER", "Customer not found.");
    } else {
      const name = (input.customer?.name ?? "").trim().slice(0, 120);
      if (!name) throw new InvoiceError("CUSTOMER", "Choose a customer or enter a name.");
      customer = await upsertCustomer(db, input.businessId, { name, phone: input.customer?.phone, email: input.customer?.email }, true);
    }

    const terms = Math.min(365, Math.max(0, Number(business.invoice_terms_days) || 0));
    const due = input.dueDate || addDays(today, terms);
    const month = myNow().month.replace("-", "");
    // Same counter as lib/payments.ts createInvoice, so receipts and invoices share one sequence per business per month.
    const seq = await nextNumber(db, `inv:${input.businessId}:${month}`);
    const number = `INV-${input.businessId.slice(0, 4).toUpperCase()}-${month}-${String(seq).padStart(4, "0")}`;
    return (
      await db.query<any>(
        `INSERT INTO invoices (number, business_id, outlet_id, customer_id, bill_to, email, lines, total_cents, paid_cents, date, kind, status, due_date, notes, bill_address, discount_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'invoice','unpaid',$10,$11,$12,$13) RETURNING *`,
        [number, input.businessId, input.outletId, customer.id, customer.name, customer.email ?? "", JSON.stringify(lines), total, today, due, (input.notes ?? "").trim().slice(0, 1000), (input.billAddress ?? "").trim().slice(0, 400), discount]
      )
    )[0];
  });
}

/**
 * An event is paid through one invoice. What has been paid on it is spread over the event's sessions in date
 * order, so each booking shows the right amount paid on the calendar, at check-in and on its ticket.
 */
export async function spreadEventPayment(db: Queryable, invoiceId: string, paidCents: number) {
  const ev = (await db.query<{ id: string }>("SELECT id FROM group_events WHERE invoice_id = $1", [invoiceId]))[0];
  if (!ev) return;
  const sessions = await db.query<any>("SELECT id, price_cents FROM bookings WHERE event_id = $1 AND status IN ('confirmed','checked_in','completed') ORDER BY date, start_min, created_at", [ev.id]);
  let left = Math.max(0, paidCents);
  for (const s of sessions) {
    const part = Math.min(s.price_cents, left);
    left -= part;
    await db.query("UPDATE bookings SET paid_cents = $2 WHERE id = $1", [s.id, part]);
  }
}

async function lockInvoice(db: Queryable, invoiceId: string, businessId: string) {
  const inv = (await db.query<any>("SELECT * FROM invoices WHERE id = $1 AND business_id = $2 FOR UPDATE", [invoiceId, businessId]))[0];
  if (!inv) throw new InvoiceError("NOT_FOUND", "Invoice not found.");
  const credited = (await db.query<{ cents: number }>("SELECT COALESCE(SUM(-total_cents),0)::int AS cents FROM invoices WHERE ref_invoice_id = $1 AND kind = 'credit' AND status <> 'void'", [inv.id]))[0].cents;
  return { ...inv, credited_cents: credited };
}

/** Record money received against an invoice. The payment row and the invoice totals change together or not at all. */
export async function recordInvoicePayment(invoiceId: string, businessId: string, pay: { amountCents: number; method: string; date?: string }) {
  const amount = Number(pay.amountCents);
  if (!Number.isInteger(amount) || amount <= 0) throw new InvoiceError("AMOUNT", "Enter an amount more than zero.");
  if (!(INVOICE_METHODS as readonly string[]).includes(pay.method)) throw new InvoiceError("METHOD", "Choose how the payment was made.");
  const today = myNow().date;
  const date = pay.date || today;
  if (!isDate(date)) throw new InvoiceError("DATE", "Enter a valid payment date.");
  if (date > today) throw new InvoiceError("DATE", "The payment date cannot be in the future.");

  return tx(async (db) => {
    const inv = await lockInvoice(db, invoiceId, businessId);
    if (inv.kind !== "invoice") throw new InvoiceError("KIND", "Payments can only be recorded on invoices.");
    if (inv.status === "void") throw new InvoiceError("VOID", "This invoice is void.");
    if (date < inv.date) throw new InvoiceError("DATE", "The payment date cannot be before the invoice date.");
    const balance = balanceOf(inv);
    if (balance <= 0) throw new InvoiceError("PAID", "This invoice is already paid in full.");
    if (amount > balance) throw new InvoiceError("OVERPAY", `The balance due is ${rm(balance)}. Enter that amount or less.`);
    const payment = (
      await db.query<any>(
        `INSERT INTO payments (business_id, outlet_id, invoice_id, purpose, provider, method, amount_cents, online, status, date, paid_at)
         VALUES ($1,$2,$3,'invoice','counter',$4,$5,false,'paid',$6,now()) RETURNING *`,
        [inv.business_id, inv.outlet_id, inv.id, pay.method, amount, date]
      )
    )[0];
    const paid = inv.paid_cents + amount;
    const status = paid + inv.credited_cents >= inv.total_cents ? "paid" : "part_paid";
    const invoice = (await db.query<any>("UPDATE invoices SET paid_cents = $2, status = $3 WHERE id = $1 RETURNING *", [inv.id, paid, status]))[0];
    await spreadEventPayment(db, inv.id, paid);
    return { invoice, payment };
  });
}

/** Cancel an invoice that was raised by mistake. Only possible while nothing has been paid or credited. */
export async function voidInvoice(invoiceId: string, businessId: string) {
  return tx(async (db) => {
    const inv = await lockInvoice(db, invoiceId, businessId);
    if (inv.kind !== "invoice") throw new InvoiceError("KIND", "Only invoices can be voided.");
    if (inv.status === "void") throw new InvoiceError("VOID", "This invoice is already void.");
    if (inv.paid_cents > 0) throw new InvoiceError("PAID", "This invoice has payments on it. Issue a credit note instead.");
    if (inv.credited_cents > 0) throw new InvoiceError("CREDITED", "This invoice has a credit note on it and cannot be voided.");
    return (await db.query<any>("UPDATE invoices SET status = 'void', voided_at = now() WHERE id = $1 RETURNING *", [inv.id]))[0];
  });
}

/**
 * Credit all or part of a paid or part-paid invoice. Creates a separate document with a negative total that points
 * back at the original. No money moves: any refund to the customer is recorded separately.
 */
export async function createCreditNote(invoiceId: string, businessId: string, credit: { amountCents: number; reason: string }) {
  const amount = Number(credit.amountCents);
  const reason = String(credit.reason ?? "").trim().slice(0, 300);
  if (!Number.isInteger(amount) || amount <= 0) throw new InvoiceError("AMOUNT", "Enter a credit amount more than zero.");
  if (!reason) throw new InvoiceError("REASON", "Give a reason for the credit note.");

  return tx(async (db) => {
    const inv = await lockInvoice(db, invoiceId, businessId);
    if (inv.kind !== "invoice") throw new InvoiceError("KIND", "Credit notes can only be issued against invoices.");
    if (inv.status === "void") throw new InvoiceError("VOID", "This invoice is void.");
    if (inv.paid_cents <= 0) throw new InvoiceError("UNPAID", "Nothing has been paid on this invoice. Void it instead.");
    const room = inv.total_cents - inv.credited_cents;
    if (amount > room) throw new InvoiceError("OVER_CREDIT", room > 0 ? `Up to ${rm(room)} can still be credited on this invoice.` : "This invoice has already been credited in full.");
    const month = myNow().month.replace("-", "");
    const seq = await nextNumber(db, `cn:${businessId}:${month}`);
    const number = `CN-${businessId.slice(0, 4).toUpperCase()}-${month}-${String(seq).padStart(4, "0")}`;
    const note = (
      await db.query<any>(
        `INSERT INTO invoices (number, business_id, outlet_id, customer_id, bill_to, email, lines, total_cents, paid_cents, date, kind, status, notes, bill_address, ref_invoice_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'credit','paid',$10,$11,$12) RETURNING *`,
        [number, inv.business_id, inv.outlet_id, inv.customer_id, inv.bill_to, inv.email, JSON.stringify([{ name: `Credit for invoice ${inv.number}: ${reason}`, qty: 1, cents: -amount }]), -amount, myNow().date, reason, inv.bill_address, inv.id]
      )
    )[0];
    // A credit can clear what was still owed on a part-paid invoice.
    if (inv.paid_cents + inv.credited_cents + amount >= inv.total_cents && inv.status !== "paid") {
      await db.query("UPDATE invoices SET status = 'paid' WHERE id = $1", [inv.id]);
    }
    return note;
  });
}

export interface StatementRow {
  date: string;
  type: "invoice" | "payment" | "credit";
  ref: string;
  detail: string;
  invoiceId: string;
  /** Positive adds to what the customer owes, negative reduces it. */
  amountCents: number;
  balanceCents: number;
}

/**
 * Statement of account for one customer: manual invoices, the payments recorded on them and credit notes.
 * Automatic receipts are left out because they are paid at the moment they are issued.
 * A negative balance means the customer is in credit.
 */
export async function statementFor(customerId: string, businessId: string, from: string, to: string, outletIds?: string[]) {
  if (!isDate(from) || !isDate(to) || from > to) throw new InvoiceError("DATE", "Choose a valid date range.");
  const customer = await q1<any>("SELECT * FROM customers WHERE id = $1 AND business_id = $2", [customerId, businessId]);
  if (!customer) throw new InvoiceError("NOT_FOUND", "Customer not found.");
  const params: unknown[] = [customerId, businessId];
  let scope = "";
  if (outletIds) {
    params.push(outletIds);
    scope = " AND i.outlet_id = ANY($3)";
  }
  const docs = await q<any>(
    `SELECT i.id, i.number, i.kind, i.date, i.total_cents, i.notes, i.created_at, r.number AS ref_number
     FROM invoices i LEFT JOIN invoices r ON r.id = i.ref_invoice_id
     WHERE i.customer_id = $1 AND i.business_id = $2 AND i.kind IN ('invoice','credit') AND i.status <> 'void' AND i.date <= $${params.length + 1}${scope}`,
    [...params, to]
  );
  const pays = await q<any>(
    `SELECT p.id, p.date, p.amount_cents, p.method, p.created_at, i.id AS invoice_id, i.number
     FROM payments p JOIN invoices i ON i.id = p.invoice_id
     WHERE i.customer_id = $1 AND i.business_id = $2 AND i.kind = 'invoice' AND p.purpose = 'invoice' AND p.status = 'paid' AND p.date <= $${params.length + 1}${scope}`,
    [...params, to]
  );
  type Entry = Omit<StatementRow, "balanceCents"> & { at: number };
  const entries: Entry[] = [
    ...docs.map((d): Entry => ({
      date: d.date,
      type: d.kind === "credit" ? "credit" : "invoice",
      ref: d.number,
      detail: d.kind === "credit" ? `Credit note for ${d.ref_number ?? "an invoice"}${d.notes ? `: ${d.notes}` : ""}` : "Invoice",
      invoiceId: d.id,
      amountCents: d.total_cents,
      at: new Date(d.created_at).getTime(),
    })),
    ...pays.map((p): Entry => ({
      date: p.date,
      type: "payment",
      ref: p.number,
      detail: `Payment received, ${METHOD_LABEL[p.method] ?? p.method}`,
      invoiceId: p.invoice_id,
      amountCents: -p.amount_cents,
      at: new Date(p.created_at).getTime(),
    })),
  ].sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1));

  let balance = 0;
  let opening = 0;
  const rows: StatementRow[] = [];
  let invoiced = 0;
  let paid = 0;
  let credited = 0;
  for (const e of entries) {
    balance += e.amountCents;
    if (e.date < from) {
      opening = balance;
      continue;
    }
    if (e.type === "invoice") invoiced += e.amountCents;
    else if (e.type === "payment") paid += -e.amountCents;
    else credited += -e.amountCents;
    const { at: _at, ...row } = e;
    rows.push({ ...row, balanceCents: balance });
  }
  return { customer, from, to, openingCents: opening, rows, invoicedCents: invoiced, paidCents: paid, creditedCents: credited, closingCents: balance };
}

export type AgeBucket = "current" | "d1_30" | "d31_60" | "d60_plus";
export const BUCKET_LABEL: Record<AgeBucket, string> = { current: "Not yet due", d1_30: "1 to 30 days overdue", d31_60: "31 to 60 days overdue", d60_plus: "Over 60 days overdue" };

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Unpaid and part-paid invoices, grouped by how long past the due date they are. */
export async function agedReceivables(businessId: string, outletIds: string[], today = myNow().date) {
  const rows = await q<any>(
    `SELECT ${INVOICE_COLS}, cu.name AS customer_name FROM invoices i LEFT JOIN customers cu ON cu.id = i.customer_id
     WHERE i.business_id = $1 AND i.outlet_id = ANY($2) AND i.kind = 'invoice' AND i.status IN ('unpaid','part_paid')
     ORDER BY COALESCE(i.due_date, i.date), i.created_at`,
    [businessId, outletIds]
  );
  const mk = () => ({ cents: 0, count: 0, invoices: [] as any[] });
  const buckets: Record<AgeBucket, ReturnType<typeof mk>> = { current: mk(), d1_30: mk(), d31_60: mk(), d60_plus: mk() };
  let total = 0;
  for (const r of rows) {
    const balance = balanceOf(r);
    if (balance <= 0) continue;
    const days = Math.max(0, daysBetween(r.due_date || r.date, today));
    const key: AgeBucket = days <= 0 ? "current" : days <= 30 ? "d1_30" : days <= 60 ? "d31_60" : "d60_plus";
    buckets[key].cents += balance;
    buckets[key].count += 1;
    buckets[key].invoices.push({ ...r, balance_cents: balance, days_overdue: days });
    total += balance;
  }
  return { buckets, totalCents: total, overdueCents: total - buckets.current.cents, count: rows.length };
}

/** Invoices past their due date that still have a balance and an email address to chase. For the daily reminder job. */
export async function overdueInvoices(limit = 200) {
  const today = myNow().date;
  const rows = await q<any>(
    `SELECT ${INVOICE_COLS}, COALESCE(NULLIF(i.email, ''), cu.email, '') AS customer_email, COALESCE(NULLIF(i.bill_to, ''), cu.name, '') AS customer_name,
            o.name AS outlet_name, b.name AS business_name
     FROM invoices i JOIN outlets o ON o.id = i.outlet_id JOIN businesses b ON b.id = i.business_id LEFT JOIN customers cu ON cu.id = i.customer_id
     WHERE i.kind = 'invoice' AND i.status IN ('unpaid','part_paid') AND i.due_date IS NOT NULL AND i.due_date < $1
       AND COALESCE(NULLIF(i.email, ''), cu.email, '') <> ''
     ORDER BY i.due_date, i.created_at LIMIT $2`,
    [today, Math.min(1000, Math.max(1, Math.round(limit) || 200))]
  );
  return rows
    .map((r) => ({ ...r, balance_cents: balanceOf(r), days_overdue: daysBetween(r.due_date, today), url: `${appUrl()}/invoice/${r.id}` }))
    .filter((r) => r.balance_cents > 0);
}

/** One document with everything needed to show it. Scoped to a business unless read by its public link. */
export async function loadInvoice(invoiceId: string, businessId?: string, outletIds?: string[]) {
  const params: unknown[] = [invoiceId];
  let where = "i.id = $1";
  if (businessId) {
    params.push(businessId);
    where += ` AND i.business_id = $${params.length}`;
  }
  if (outletIds) {
    params.push(outletIds);
    where += ` AND i.outlet_id = ANY($${params.length})`;
  }
  return q1<any>(
    `SELECT ${INVOICE_COLS}, o.name AS outlet_name, o.address AS outlet_address, o.phone AS outlet_phone,
            b.name AS business_name, b.legal_name, b.reg_no, b.tax_no, b.invoice_address, b.invoice_footer,
            r.number AS ref_number
     FROM invoices i JOIN outlets o ON o.id = i.outlet_id JOIN businesses b ON b.id = i.business_id LEFT JOIN invoices r ON r.id = i.ref_invoice_id
     WHERE ${where}`,
    params
  );
}

/** Email a document to its customer with wording that fits an invoice, a receipt or a credit note. */
export async function emailInvoiceDocument(invoiceId: string) {
  const inv = await loadInvoice(invoiceId);
  if (!inv?.email) return false;
  if (inv.status === "void") return false;
  const lines = (inv.lines as InvoiceLine[]) ?? [];
  const from = inv.legal_name || inv.outlet_name;
  const balance = balanceOf(inv);
  const cell = "padding:6px 0;";
  const sum = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:${bold ? "10px" : "2px"} 0;${bold ? "border-top:1px solid #e4e4e7;font-weight:700;" : ""}">${label}</td><td style="padding:${bold ? "10px" : "2px"} 0;text-align:right;${bold ? "border-top:1px solid #e4e4e7;font-weight:700;" : ""}">${value}</td></tr>`;
  const rows = lines.map((l) => `<tr><td style="${cell}">${escapeHtml(l.name)}${l.qty !== 1 ? ` x ${l.qty}` : ""}</td><td style="${cell}text-align:right;">${rm(l.qty * l.cents)}</td></tr>`).join("");
  const table = (extra: string) => `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #e4e4e7;margin-top:8px;">${rows}${extra}</table>`;

  let subject: string;
  let title: string;
  let bodyHtml: string;
  let ctaLabel: string;
  if (inv.kind === "credit") {
    subject = `Credit note ${inv.number} from ${from}`;
    title = `Credit note ${inv.number}`;
    ctaLabel = "View credit note";
    bodyHtml = `<p>${escapeHtml(from)} has issued a credit of <strong>${rm(-inv.total_cents)}</strong>${inv.ref_number ? ` against invoice ${escapeHtml(inv.ref_number)}` : ""}.</p>
      ${inv.notes ? `<p>Reason: ${escapeHtml(inv.notes)}</p>` : ""}
      <p>This credit note does not move any money by itself. If a refund is due, ${escapeHtml(inv.outlet_name)} will arrange it with you.</p>`;
  } else if (inv.kind === "invoice") {
    const overdue = balance > 0 && inv.due_date && inv.due_date < myNow().date;
    subject = balance > 0 ? `Invoice ${inv.number} from ${from}: ${rm(balance)} due${inv.due_date ? ` by ${fmtDate(inv.due_date)}` : ""}` : `Invoice ${inv.number} from ${from} (paid)`;
    title = `Invoice ${inv.number}`;
    ctaLabel = "View invoice";
    const lead =
      balance <= 0
        ? `<p>This invoice from ${escapeHtml(from)} is paid in full. Thank you.</p>`
        : `<p>${escapeHtml(from)} has sent you an invoice. <strong>${rm(balance)}</strong> is ${overdue ? "overdue. It was due on" : "due by"} <strong>${inv.due_date ? fmtDate(inv.due_date) : "the agreed date"}</strong>.</p>`;
    bodyHtml = `${lead}<p>Issued ${fmtDate(inv.date)}</p>
      ${table(
        (inv.discount_cents > 0 ? sum("Discount", `-${rm(inv.discount_cents)}`) : "") +
          sum("Total", rm(inv.total_cents), true) +
          sum("Paid", rm(inv.paid_cents)) +
          (inv.credited_cents > 0 ? sum("Credited", rm(inv.credited_cents)) : "") +
          sum("Balance due", rm(balance))
      )}
      ${inv.notes ? `<p style="margin-top:12px;">${escapeHtml(inv.notes)}</p>` : ""}
      ${inv.invoice_footer && balance > 0 ? `<p style="margin-top:12px;white-space:pre-line;">${escapeHtml(inv.invoice_footer)}</p>` : ""}`;
  } else {
    subject = `Receipt ${inv.number} from ${inv.outlet_name}`;
    title = `Receipt ${inv.number}`;
    ctaLabel = "View receipt";
    bodyHtml = `<p>Thank you for your payment to ${escapeHtml(inv.outlet_name)}. ${fmtDate(inv.date)}</p>
      ${table(sum("Total", rm(inv.total_cents), true) + sum("Paid", rm(inv.paid_cents)) + (balance > 0 ? sum("Balance", rm(balance)) : ""))}`;
  }
  const ok = await sendEmail({ businessId: inv.business_id, outletId: inv.outlet_id, kind: "invoice" }, inv.email, subject, { title, bodyHtml, ctaLabel, ctaUrl: `${appUrl()}/invoice/${inv.id}` });
  if (ok) await q("UPDATE invoices SET emailed_at = now() WHERE id = $1", [inv.id]);
  return ok;
}
