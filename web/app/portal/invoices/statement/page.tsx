import { PrintButton } from "@/components/client";
import { Card, Empty, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { InvoiceError, statementFor } from "@/lib/invoicing";
import { portalCtx } from "@/lib/session";
import { addDays, fmtDate, isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { PrintSheet } from "../document";

export const metadata = { title: "Statement of account" };

/** A balance where a minus sign would be easy to miss: say plainly who owes whom. */
function owed(cents: number) {
  return cents < 0 ? `${rm(-cents)} in credit` : rm(cents);
}

export default async function Statement({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const outletIds = ctx.outlets.map((o) => o.id);
  const today = myNow().date;
  const to = isDate(p.to) ? p.to : today;
  const from = isDate(p.from) && p.from <= to ? p.from : addDays(to, -90);

  if (!p.customer) {
    const customers = await q<any>(
      `SELECT c.id, c.name, c.phone, c.email, COUNT(*)::int AS n,
              COALESCE(SUM(CASE WHEN i.kind = 'invoice' THEN i.total_cents - i.paid_cents ELSE i.total_cents END),0)::int AS balance
       FROM invoices i JOIN customers c ON c.id = i.customer_id
       WHERE i.business_id = $1 AND i.outlet_id = ANY($2) AND i.kind IN ('invoice','credit') AND i.status <> 'void'
       GROUP BY c.id, c.name, c.phone, c.email ORDER BY balance DESC, c.name LIMIT 300`,
      [ctx.business.id, outletIds]
    );
    return (
      <>
        <PageHeader title="Statements of account" sub="Choose a customer to see their invoices, payments and credit notes with a running balance.">
          <Link href="/portal/invoices" className="bk-btn-ghost">Back to invoices</Link>
        </PageHeader>
        <Card>
          {customers.length ? (
            <TableWrap>
              <table className="bk-table">
                <thead><tr><th>Customer</th><th>Contact</th><th className="text-right">Documents</th><th className="text-right">Balance</th><th><span className="sr-only">Open</span></th></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold">{c.name}</td>
                      <td className="break-all">{c.phone || c.email || <span className="bk-muted">None</span>}</td>
                      <td className="text-right tabular-nums">{c.n}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">{owed(c.balance)}</td>
                      <td><div className="flex justify-end"><Link href={`/portal/invoices/statement?customer=${c.id}`} className="bk-btn-ghost bk-btn-sm" aria-label={`Statement for ${c.name}`}>Statement</Link></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : <Empty title="No invoiced customers yet">Statements cover the invoices you raise by hand. Create an invoice first.</Empty>}
        </Card>
      </>
    );
  }

  let st: Awaited<ReturnType<typeof statementFor>> | null = null;
  try {
    st = await statementFor(p.customer, ctx.business.id, from, to, outletIds);
  } catch (err) {
    if (!(err instanceof InvoiceError)) throw err;
  }
  if (!st) {
    return (
      <>
        <PageHeader title="Statement of account"><Link href="/portal/invoices/statement" className="bk-btn-ghost">All statements</Link></PageHeader>
        <Notice err="Customer not found." />
      </>
    );
  }
  const b = ctx.business;
  const c = st.customer;
  const address = b.invoice_address || (ctx.outlets.length === 1 ? ctx.outlet.address : "");
  return (
    <>
      <PrintSheet />
      <div className="no-print">
        <PageHeader title="Statement of account" sub={`${c.name}, ${fmtDate(from)} to ${fmtDate(to)}`}>
          <Link href="/portal/invoices/statement" className="bk-btn-ghost">All statements</Link>
          <Link href={`/portal/invoices/new?customer=${c.id}`} className="bk-btn-ghost">New invoice</Link>
          <PrintButton label="Print or save as PDF" />
        </PageHeader>
        <Card className="mb-5">
          <form className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <input type="hidden" name="customer" value={c.id} />
            <label className="block"><span className="bk-label">From</span><input name="from" type="date" required defaultValue={from} max={today} className="bk-input" /></label>
            <label className="block"><span className="bk-label">To</span><input name="to" type="date" required defaultValue={to} max={today} className="bk-input" /></label>
            <button className="bk-btn-ghost col-span-2">Show period</button>
          </form>
        </Card>
      </div>

      <article className="mx-auto w-full max-w-[210mm] rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-900 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between print:flex-row print:justify-between">
          <div className="min-w-0">
            <p className="break-words text-xl font-extrabold tracking-tight text-zinc-950">{b.legal_name || b.name}</p>
            {b.reg_no ? <p className="mt-1 text-xs text-zinc-600">Registration no. {b.reg_no}</p> : null}
            {b.tax_no ? <p className="text-xs text-zinc-600">SST / tax no. {b.tax_no}</p> : null}
            {address ? <p className="mt-1 max-w-xs whitespace-pre-line break-words text-xs text-zinc-600">{address}</p> : null}
          </div>
          <div className="shrink-0 sm:text-right print:text-right">
            <h2 className="text-2xl font-extrabold uppercase tracking-widest text-zinc-950">Statement</h2>
            <p className="mt-1 text-zinc-600">{fmtDate(from)} to {fmtDate(to)}</p>
          </div>
        </div>

        <div className="mt-8 grid gap-6 border-t border-zinc-200 pt-6 sm:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">Account of</p>
            <p className="mt-1 break-words font-semibold">{c.name}</p>
            {c.phone ? <p className="text-zinc-600">{c.phone}</p> : null}
            {c.email ? <p className="break-all text-zinc-600">{c.email}</p> : null}
          </div>
          <dl className="grid w-full max-w-xs grid-cols-[1fr_auto] content-start gap-x-6 gap-y-1 sm:justify-self-end print:justify-self-end">
            <dt className="text-zinc-500">Opening balance</dt><dd className="text-right tabular-nums">{owed(st.openingCents)}</dd>
            <dt className="text-zinc-500">Invoiced</dt><dd className="text-right tabular-nums">{rm(st.invoicedCents)}</dd>
            <dt className="text-zinc-500">Payments received</dt><dd className="text-right tabular-nums">{rm(st.paidCents)}</dd>
            <dt className="text-zinc-500">Credit notes</dt><dd className="text-right tabular-nums">{rm(st.creditedCents)}</dd>
            <dt className="border-t border-zinc-300 pt-1 font-bold text-zinc-950">{st.closingCents < 0 ? "Balance" : "Balance due"}</dt><dd className="border-t border-zinc-300 pt-1 text-right font-bold tabular-nums text-zinc-950">{owed(st.closingCents)}</dd>
          </dl>
        </div>

        <div className="mt-8 overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[30rem] border-collapse print:min-w-0">
            <thead>
              <tr className="border-b-2 border-zinc-900 text-left text-[11px] uppercase tracking-wide text-zinc-600">
                <th scope="col" className="py-2 pr-3 font-bold">Date</th>
                <th scope="col" className="py-2 pr-3 font-bold">Details</th>
                <th scope="col" className="py-2 pl-3 text-right font-bold">Charges</th>
                <th scope="col" className="py-2 pl-3 text-right font-bold">Credits</th>
                <th scope="col" className="py-2 pl-3 text-right font-bold">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-zinc-200 text-zinc-600">
                <td className="whitespace-nowrap py-2 pr-3">{from}</td>
                <td className="py-2 pr-3">Opening balance</td>
                <td /><td />
                <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{owed(st.openingCents)}</td>
              </tr>
              {st.rows.map((r, i) => (
                <tr key={i} className="break-inside-avoid border-b border-zinc-200 align-top">
                  <td className="whitespace-nowrap py-2 pr-3">{r.date}</td>
                  <td className="py-2 pr-3">
                    <Link href={`/portal/invoices/${r.invoiceId}`} className="font-semibold text-zinc-950 hover:text-blue-700 print:text-zinc-950">{r.ref}</Link>
                    <span className="block break-words text-xs text-zinc-600">{r.detail}</span>
                  </td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{r.amountCents > 0 ? rm(r.amountCents) : ""}</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{r.amountCents < 0 ? rm(-r.amountCents) : ""}</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums">{owed(r.balanceCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-zinc-900 font-bold text-zinc-950">
                <td className="whitespace-nowrap py-2 pr-3">{to}</td>
                <td className="py-2 pr-3">Closing balance</td>
                <td /><td />
                <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{owed(st.closingCents)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {st.rows.length === 0 ? <p className="mt-4 text-zinc-600">Nothing happened on this account in this period.</p> : null}

        {b.invoice_footer && st.closingCents > 0 ? (
          <div className="mt-6 break-inside-avoid">
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">Payment details</p>
            <p className="mt-1 whitespace-pre-line break-words text-zinc-700">{b.invoice_footer}</p>
          </div>
        ) : null}
        <p className="mt-10 border-t border-zinc-200 pt-4 text-center text-[11px] text-zinc-500">Covers invoices, payments recorded on them and credit notes. Issued through BookItLah by Zylax Technologies.</p>
      </article>
    </>
  );
}
