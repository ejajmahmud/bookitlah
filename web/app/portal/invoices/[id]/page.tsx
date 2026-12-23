import { CopyButton, PrintButton, Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { balanceOf, displayStatus, INVOICE_METHODS, KIND_LABEL, loadInvoice, METHOD_LABEL, STATUS_LABEL, STATUS_TONE } from "@/lib/invoicing";
import { atLeast, portalCtx } from "@/lib/session";
import { appUrl, fmtDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";
import { creditNoteAction, emailInvoiceAction, recordPaymentAction, voidInvoiceAction } from "../../invoice-actions";
import { InvoiceDocument, PrintSheet } from "../document";

export const metadata = { title: "Invoice" };

export default async function InvoiceDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const inv = await loadInvoice((await params).id, ctx.business.id, ctx.outlets.map((o) => o.id));
  if (!inv) notFound();
  const [payments, credits] = await Promise.all([
    q<any>("SELECT * FROM payments WHERE invoice_id = $1 AND business_id = $2 AND status = 'paid' ORDER BY date, created_at", [inv.id, ctx.business.id]),
    q<any>("SELECT id, number, date, total_cents, notes FROM invoices WHERE ref_invoice_id = $1 AND business_id = $2 AND kind = 'credit' ORDER BY created_at", [inv.id, ctx.business.id]),
  ]);
  const today = myNow().date;
  const status = displayStatus(inv, today);
  const balance = balanceOf(inv);
  const owner = atLeast(ctx, "owner");
  const isInvoice = inv.kind === "invoice";
  const voided = inv.status === "void";
  const canPay = isInvoice && !voided && balance > 0;
  const canVoid = isInvoice && !voided && inv.paid_cents === 0 && inv.credited_cents === 0;
  const creditRoom = inv.total_cents - inv.credited_cents;
  const canCredit = isInvoice && !voided && inv.paid_cents > 0 && creditRoom > 0;
  const link = `${appUrl()}/invoice/${inv.id}`;
  const what = KIND_LABEL[inv.kind] ?? "Receipt";
  return (
    <>
      <PrintSheet />
      <div className="no-print">
        <PageHeader title={`${what} ${inv.number}`} sub={`${inv.bill_to || "Walk-in customer"}, issued ${fmtDate(inv.date)} by ${inv.outlet_name}`}>
          <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
          <Link href="/portal/invoices" className="bk-btn-ghost">Back to invoices</Link>
        </PageHeader>
        <Notice ok={p.ok} err={p.err} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px] print:block">
        <div className="min-w-0">
          <InvoiceDocument inv={inv} />
        </div>
        <div className="no-print space-y-5">
          <Card title="Share">
            <div className="flex flex-wrap gap-2">
              <CopyButton text={link} label="Copy link" />
              <PrintButton label="Print" />
              <a href={`/invoice/${inv.id}`} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost">Customer view</a>
            </div>
            <p className="bk-muted mt-2 text-xs">Anyone with the link can view and print this {what.toLowerCase()}. No sign-in is needed.</p>
            {voided ? null : (
              <form action={emailInvoiceAction} className="mt-4 space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <input type="hidden" name="id" value={inv.id} />
                <Field label="Email to customer" hint={inv.emailed_at ? `Last emailed ${fmtDate(myNow(new Date(inv.emailed_at)).date)}.` : "Not emailed yet."}>
                  <input name="email" type="email" required maxLength={160} defaultValue={inv.email} placeholder="customer@example.com" className="bk-input" />
                </Field>
                <Submit className="bk-btn-ghost">{inv.emailed_at ? "Email again" : "Send email"}</Submit>
              </form>
            )}
          </Card>

          {isInvoice ? (
            <Card title="Payments" sub={voided ? "This invoice is void." : balance > 0 ? `${rm(balance)} still to collect${inv.due_date ? `, due ${fmtDate(inv.due_date)}` : ""}.` : "Paid in full."}>
              {payments.length ? (
                <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                  {payments.map((pay) => (
                    <li key={pay.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-zinc-700 dark:text-zinc-300">{fmtDate(pay.date)}<span className="bk-muted block text-xs">{METHOD_LABEL[pay.method] ?? pay.method}</span></span>
                      <span className="font-semibold tabular-nums text-zinc-950 dark:text-white">{rm(pay.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="bk-muted text-sm">No payments recorded yet.</p>}
              {canPay ? (
                <form action={recordPaymentAction} className="mt-4 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <input type="hidden" name="id" value={inv.id} />
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">Record a payment</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Amount (RM)"><input name="amount" type="number" inputMode="decimal" required min={0.01} max={balance / 100} step="0.01" defaultValue={(balance / 100).toFixed(2)} className="bk-input" /></Field>
                    <Field label="Date received"><input name="date" type="date" required min={inv.date} max={today} defaultValue={today} className="bk-input" /></Field>
                  </div>
                  <Field label="How it was paid">
                    <select name="method" required defaultValue="bank_transfer" className="bk-input">{INVOICE_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select>
                  </Field>
                  <Submit>Record payment</Submit>
                </form>
              ) : null}
            </Card>
          ) : null}

          {inv.kind === "credit" && inv.ref_invoice_id ? (
            <Card title="Original invoice">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">This credit note of {rm(-inv.total_cents)} was issued against <Link className="bk-link" href={`/portal/invoices/${inv.ref_invoice_id}`}>{inv.ref_number ?? "the original invoice"}</Link>.</p>
              <p className="bk-muted mt-2 text-xs">A credit note does not move money by itself. Record the refund to the customer separately.</p>
            </Card>
          ) : null}

          {isInvoice && (credits.length || (owner && canCredit)) ? (
            <Card title="Credit notes" sub="Use a credit note to reduce an invoice that has already been paid or part paid.">
              {credits.length ? (
                <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                  {credits.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0"><Link className="bk-link" href={`/portal/invoices/${c.id}`}>{c.number}</Link><span className="bk-muted block break-words text-xs">{fmtDate(c.date)}{c.notes ? `, ${c.notes}` : ""}</span></span>
                      <span className="font-semibold tabular-nums text-zinc-950 dark:text-white">{rm(-c.total_cents)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {owner && canCredit ? (
                <form action={creditNoteAction} className={`space-y-3 ${credits.length ? "mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800" : ""}`}>
                  <input type="hidden" name="id" value={inv.id} />
                  <Field label="Credit amount (RM)" hint={`Up to ${rm(creditRoom)} can be credited.`}><input name="amount" type="number" inputMode="decimal" required min={0.01} max={creditRoom / 100} step="0.01" className="bk-input" /></Field>
                  <Field label="Reason"><input name="reason" required maxLength={300} placeholder="For example: session cancelled by the venue" className="bk-input" /></Field>
                  <p className="bk-muted text-xs">A credit note does not move money by itself. Record the refund to the customer separately.</p>
                  <Submit className="bk-btn-ghost" confirm="Issue this credit note? It cannot be removed afterwards.">Issue credit note</Submit>
                </form>
              ) : null}
            </Card>
          ) : null}

          {inv.customer_id && inv.kind !== "receipt" ? (
            <Card title="Customer account">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">See every invoice, payment and credit note for {inv.bill_to || "this customer"} with a running balance.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/portal/invoices/statement?customer=${inv.customer_id}`} className="bk-btn-ghost">Statement of account</Link>
                <Link href={`/portal/invoices/new?customer=${inv.customer_id}`} className="bk-btn-ghost">New invoice for them</Link>
              </div>
            </Card>
          ) : null}

          {owner && canVoid ? (
            <Card title="Void this invoice" sub="For an invoice raised by mistake. It stays on record, marked void, and nothing is owed on it.">
              <form action={voidInvoiceAction}>
                <input type="hidden" name="id" value={inv.id} />
                <Submit className="bk-btn-danger" confirm={`Void invoice ${inv.number}? This cannot be undone.`}>Void invoice</Submit>
              </form>
            </Card>
          ) : null}
          {isInvoice && !owner && (canVoid || canCredit) ? <p className="bk-muted text-xs">Only the owner can void an invoice or issue a credit note.</p> : null}
        </div>
      </div>
    </>
  );
}
