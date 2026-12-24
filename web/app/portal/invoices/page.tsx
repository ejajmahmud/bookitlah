import { Badge, Card, Empty, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { type AgeBucket, agedReceivables, balanceOf, BUCKET_LABEL, displayStatus, INVOICE_COLS, KIND_LABEL, STATUS_LABEL, STATUS_TONE } from "@/lib/invoicing";
import { atLeast, portalCtx } from "@/lib/session";
import { isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";

export const metadata = { title: "Invoices" };

const STATUS_FILTERS: { value: string; label: string; sql: string }[] = [
  { value: "outstanding", label: "Outstanding", sql: "d.kind <> 'credit' AND d.status <> 'void' AND d.balance > 0" },
  { value: "overdue", label: "Overdue", sql: "d.kind = 'invoice' AND d.status <> 'void' AND d.balance > 0 AND d.due_date < $TODAY" },
  { value: "unpaid", label: "Unpaid", sql: "d.kind <> 'credit' AND d.status <> 'void' AND d.balance > 0 AND d.paid_cents = 0 AND d.credited_cents = 0" },
  { value: "part_paid", label: "Part paid", sql: "d.kind <> 'credit' AND d.status <> 'void' AND d.balance > 0 AND (d.paid_cents > 0 OR d.credited_cents > 0)" },
  { value: "paid", label: "Paid", sql: "d.kind <> 'credit' AND d.status <> 'void' AND d.balance <= 0" },
  { value: "void", label: "Void", sql: "d.status = 'void'" },
];
const BUCKETS: AgeBucket[] = ["current", "d1_30", "d31_60", "d60_plus"];

export default async function Invoices({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const now = myNow();
  const params: unknown[] = [ctx.business.id, ctx.outlet.id];
  const add = (v: unknown) => `$${params.push(v)}`;
  const where: string[] = [];
  const status = STATUS_FILTERS.find((s) => s.value === p.status);
  if (status) where.push(status.sql.replace("$TODAY", add(now.date)));
  if (p.kind && p.kind in KIND_LABEL) where.push(`d.kind = ${add(p.kind)}`);
  if (isDate(p.from)) where.push(`d.date >= ${add(p.from)}`);
  if (isDate(p.to)) where.push(`d.date <= ${add(p.to)}`);
  if (p.q) {
    const like = add(`%${p.q.toLowerCase().slice(0, 80)}%`);
    where.push(`(lower(d.number) LIKE ${like} OR lower(d.bill_to) LIKE ${like} OR lower(d.email) LIKE ${like})`);
  }
  const [rows, aged, paidMonth] = await Promise.all([
    q<any>(
      `WITH d AS (
         SELECT x.*, x.total_cents - x.paid_cents - x.credited_cents AS balance
         FROM (SELECT ${INVOICE_COLS} FROM invoices i WHERE i.business_id = $1 AND i.outlet_id = $2) x
       )
       SELECT * FROM d ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY d.created_at DESC LIMIT 200`,
      params
    ),
    agedReceivables(ctx.business.id, [ctx.outlet.id]),
    q1<{ cents: number; n: number }>(
      "SELECT COALESCE(SUM(amount_cents),0)::int AS cents, COUNT(*)::int AS n FROM payments WHERE business_id = $1 AND outlet_id = $2 AND purpose IN ('invoice','counter','booking') AND status = 'paid' AND date LIKE $3",
      [ctx.business.id, ctx.outlet.id, `${now.month}-%`]
    ),
  ]);
  const filtered = Boolean(status || p.kind || p.from || p.to || p.q);
  const overdueCount = aged.count - aged.buckets.current.count;
  return (
    <>
      <PageHeader title="Invoices" sub={`Invoices you raise, plus the receipts issued automatically for paid bookings and counter sales at ${ctx.outlet.name}.`}>
        {atLeast(ctx, "owner") ? <Link href="/portal/invoices/settings" className="bk-btn-ghost">Invoice details</Link> : null}
        <Link href="/portal/invoices/statement" className="bk-btn-ghost">Statements</Link>
        <Link href="/portal/invoices/new" className="bk-btn">New invoice</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Stat label="Outstanding" value={rm(aged.totalCents)} hint={aged.count ? `${aged.count} open ${aged.count === 1 ? "invoice" : "invoices"}` : "Nothing is owed to you. Receipts for paid sales are never outstanding."} />
        <Stat label="Overdue" value={<span className={aged.overdueCents > 0 ? "text-red-600 dark:text-red-400" : undefined}>{rm(aged.overdueCents)}</span>} hint={overdueCount ? `${overdueCount} past the due date` : "Nothing is past its due date"} />
        <Stat label="Paid this month" value={rm(paidMonth?.cents ?? 0)} hint={`${paidMonth?.n ?? 0} ${(paidMonth?.n ?? 0) === 1 ? "payment" : "payments"} on invoices, bookings and counter sales`} />
      </div>

      {aged.count ? (
        <Card title="Money owed, by age" sub="Open invoices grouped by how far past the due date they are." className="mb-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {BUCKETS.map((k) => (
              <div key={k} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="bk-muted text-xs font-semibold">{BUCKET_LABEL[k]}</p>
                <p className={`mt-1 break-words text-lg font-bold ${k !== "current" && aged.buckets[k].cents > 0 ? "text-red-600 dark:text-red-400" : "text-zinc-950 dark:text-white"}`}>{rm(aged.buckets[k].cents)}</p>
                <p className="bk-muted text-xs">{aged.buckets[k].count} {aged.buckets[k].count === 1 ? "invoice" : "invoices"}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <form className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto] lg:items-end">
          <label className="col-span-2 block lg:col-span-1"><span className="bk-label">Search</span><input name="q" defaultValue={p.q} placeholder="Number, name or email" className="bk-input" /></label>
          <label className="block"><span className="bk-label">Status</span>
            <select name="status" defaultValue={status?.value ?? ""} className="bk-input"><option value="">Any status</option>{STATUS_FILTERS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          </label>
          <label className="block"><span className="bk-label">Type</span>
            <select name="kind" defaultValue={p.kind in KIND_LABEL ? p.kind : ""} className="bk-input"><option value="">Any type</option><option value="invoice">Invoices</option><option value="receipt">Receipts</option><option value="credit">Credit notes</option></select>
          </label>
          <label className="block"><span className="bk-label">From</span><input name="from" type="date" defaultValue={isDate(p.from) ? p.from : ""} className="bk-input" /></label>
          <label className="block"><span className="bk-label">To</span><input name="to" type="date" defaultValue={isDate(p.to) ? p.to : ""} className="bk-input" /></label>
          <div className="col-span-2 flex gap-2 lg:col-span-1">
            <button className="bk-btn-ghost flex-1 lg:flex-none">Filter</button>
            {filtered ? <Link href="/portal/invoices" className="bk-btn-ghost flex-1 lg:flex-none">Clear</Link> : null}
          </div>
        </form>
        {rows.length ? (
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Number</th><th>Date</th><th>Due</th><th>Customer</th><th className="text-right">Total</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((i) => {
                  const st = displayStatus(i, now.date);
                  return (
                    <tr key={i.id}>
                      <td className="whitespace-nowrap"><Link className="bk-link" href={`/portal/invoices/${i.id}`}>{i.number}</Link>{i.kind !== "invoice" ? <div className="bk-muted text-xs">{KIND_LABEL[i.kind] ?? "Receipt"}</div> : null}</td>
                      <td className="whitespace-nowrap">{i.date}</td>
                      <td className="whitespace-nowrap">{i.kind === "invoice" && i.due_date ? i.due_date : <span className="bk-muted">None</span>}</td>
                      <td className="min-w-40">{i.bill_to || "Walk-in"}{i.email ? <div className="bk-muted break-all text-xs">{i.email}</div> : null}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{rm(i.total_cents)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{i.kind === "credit" ? <span className="bk-muted">None</span> : rm(i.paid_cents)}</td>
                      <td className="whitespace-nowrap text-right font-semibold tabular-nums">{i.kind === "credit" ? <span className="bk-muted font-normal">None</span> : rm(balanceOf(i))}</td>
                      <td><Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge></td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <Link href={`/portal/invoices/${i.id}`} className="bk-btn-ghost bk-btn-sm" aria-label={`Open ${i.number}`}>{i.kind === "invoice" && balanceOf(i) > 0 && i.status !== "void" ? "Record payment" : "Open"}</Link>
                          <a href={`/invoice/${i.id}`} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost bk-btn-sm" aria-label={`Print view of ${i.number}`}>Print</a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        ) : filtered ? (
          <Empty title="Nothing matches these filters">Try a wider date range or clear the filters.</Empty>
        ) : (
          <Empty title="No invoices yet">Receipts appear after the first paid booking or counter sale. Use New invoice to bill a customer directly.</Empty>
        )}
        {rows.length === 200 ? <p className="bk-muted mt-3 text-xs">Showing the latest 200. Use the filters to find older documents.</p> : null}
      </Card>
    </>
  );
}
