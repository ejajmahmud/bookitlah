"use server";

import { q, q1 } from "@/lib/db";
import { back, int, str } from "@/lib/form";
import { createCreditNote, createManualInvoice, emailInvoiceDocument, InvoiceError, type InvoiceLine, MAX_LINES, recordInvoicePayment, voidInvoice } from "@/lib/invoicing";
import { audit, portalCtx, type PortalCtx } from "@/lib/session";
import { rm, toCents } from "@/lib/util";
import { redirect } from "next/navigation";

const LIST = "/portal/invoices";

/** Money typed into a form, in ringgit. Anything that is not a plain positive number becomes -1 so it is refused. */
function cents(fd: FormData, key: string) {
  const raw = str(fd, key, 20).replace(/,/g, "");
  if (!raw) return 0;
  return /^\d{1,9}(\.\d{1,2})?$/.test(raw) ? toCents(raw) : -1;
}

/** The invoice named in the form, but only if it belongs to this business and an outlet this person may see. */
async function owned(ctx: PortalCtx, fd: FormData) {
  const inv = await q1<any>("SELECT * FROM invoices WHERE id = $1 AND business_id = $2 AND outlet_id = ANY($3)", [str(fd, "id", 60), ctx.business.id, ctx.outlets.map((o) => o.id)]);
  if (!inv) back(LIST, { err: "Invoice not found." });
  return inv;
}

function fail(path: string, err: unknown): never {
  if (err instanceof InvoiceError) back(path, { err: err.message });
  throw err;
}

export async function createInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const here = `${LIST}/new`;
  const names = fd.getAll("line_name").map((v) => String(v).trim());
  const qtys = fd.getAll("line_qty").map((v) => String(v).trim());
  const prices = fd.getAll("line_price").map((v) => String(v).trim().replace(/,/g, ""));
  const lines: InvoiceLine[] = [];
  for (let i = 0; i < Math.min(names.length, MAX_LINES + 1); i++) {
    if (!names[i] && !prices[i]) continue;
    if (!names[i]) back(here, { err: "Every line needs a description." });
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(prices[i] ?? "")) back(here, { err: `Enter a price for "${names[i].slice(0, 60)}", for example 120 or 120.50.` });
    lines.push({ name: names[i], qty: /^\d{1,3}$/.test(qtys[i] ?? "") ? Number(qtys[i]) : 0, cents: toCents(prices[i]) });
  }
  const discount = cents(fd, "discount");
  if (discount < 0) back(here, { err: "Enter the discount as an amount in ringgit, for example 10 or 10.50." });
  const customerId = str(fd, "customer_id", 60);
  let invoice: any;
  try {
    invoice = await createManualInvoice({
      businessId: ctx.business.id,
      outletId: ctx.outlet.id,
      customerId: customerId || null,
      customer: customerId ? undefined : { name: str(fd, "name", 120), phone: str(fd, "phone", 30), email: str(fd, "email", 160).toLowerCase() },
      lines,
      discountCents: discount,
      notes: str(fd, "notes", 1000),
      billAddress: str(fd, "bill_address", 400),
      dueDate: str(fd, "due_date", 10) || undefined,
    });
  } catch (err) {
    fail(here, err);
  }
  await audit(ctx, "invoice.create", `${invoice.number} ${rm(invoice.total_cents)} to ${invoice.bill_to}`);
  redirect(`${LIST}/${invoice.id}?ok=${encodeURIComponent(`Invoice ${invoice.number} created. Email it or share the link when you are ready.`)}`);
}

export async function recordPaymentAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const inv = await owned(ctx, fd);
  const here = `${LIST}/${inv.id}`;
  const amount = cents(fd, "amount");
  if (amount <= 0) back(here, { err: "Enter the amount received in ringgit, for example 50 or 50.00." });
  const method = str(fd, "method", 20);
  let out: Awaited<ReturnType<typeof recordInvoicePayment>>;
  try {
    out = await recordInvoicePayment(inv.id, ctx.business.id, { amountCents: amount, method, date: str(fd, "date", 10) || undefined });
  } catch (err) {
    fail(here, err);
  }
  await audit(ctx, "invoice.payment", `${inv.number} ${rm(amount)} ${method}`);
  back(here, { ok: out.invoice.status === "paid" ? `Payment of ${rm(amount)} recorded. This invoice is now paid in full.` : `Payment of ${rm(amount)} recorded.` });
}

export async function emailInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const inv = await owned(ctx, fd);
  const here = str(fd, "back", 200) === "list" ? LIST : `${LIST}/${inv.id}`;
  if (inv.status === "void") back(here, { err: "A void invoice cannot be emailed." });
  const email = str(fd, "email", 160).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back(here, { err: "Enter a valid email address." });
  if (!email && !inv.email) back(here, { err: "Enter an email address to send this to." });
  if (email && email !== inv.email) await q("UPDATE invoices SET email = $2 WHERE id = $1 AND business_id = $3", [inv.id, email, ctx.business.id]);
  const ok = await emailInvoiceDocument(inv.id);
  if (ok) await audit(ctx, "invoice.email", `${inv.number} to ${email || inv.email}`);
  back(here, ok ? { ok: `${inv.number} emailed to ${email || inv.email}.` } : { err: "The email could not be sent. Check the address and try again." });
}

export async function voidInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const inv = await owned(ctx, fd);
  const here = `${LIST}/${inv.id}`;
  try {
    await voidInvoice(inv.id, ctx.business.id);
  } catch (err) {
    fail(here, err);
  }
  await audit(ctx, "invoice.void", inv.number);
  back(here, { ok: `Invoice ${inv.number} is now void.` });
}

export async function creditNoteAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const inv = await owned(ctx, fd);
  const here = `${LIST}/${inv.id}`;
  const amount = cents(fd, "amount");
  if (amount <= 0) back(here, { err: "Enter the credit amount in ringgit, for example 50 or 50.00." });
  let note: any;
  try {
    note = await createCreditNote(inv.id, ctx.business.id, { amountCents: amount, reason: str(fd, "reason", 300) });
  } catch (err) {
    fail(here, err);
  }
  await audit(ctx, "invoice.credit", `${note.number} ${rm(amount)} against ${inv.number}`);
  redirect(`${LIST}/${note.id}?ok=${encodeURIComponent(`Credit note ${note.number} issued. Record the refund to the customer separately.`)}`);
}

export async function saveInvoiceSettingsAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const here = `${LIST}/settings`;
  const terms = int(fd, "terms", -1);
  if (terms < 0 || terms > 365) back(here, { err: "Payment terms must be between 0 and 365 days." });
  await q("UPDATE businesses SET legal_name = $2, reg_no = $3, tax_no = $4, invoice_address = $5, invoice_footer = $6, invoice_terms_days = $7 WHERE id = $1", [
    ctx.business.id,
    str(fd, "legal_name", 160),
    str(fd, "reg_no", 60),
    str(fd, "tax_no", 60),
    str(fd, "invoice_address", 400),
    str(fd, "invoice_footer", 600),
    terms,
  ]);
  await audit(ctx, "invoice.settings", `terms ${terms} days`);
  back(here, { ok: "Invoice details saved. New and existing documents show them straight away." });
}
