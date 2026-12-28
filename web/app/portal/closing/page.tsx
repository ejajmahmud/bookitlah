import { PrintButton, Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { closingDifference, counterTakings, recentClosings } from "@/lib/closing";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { posDay, syncPos } from "@/lib/possync";
import { portalCtx } from "@/lib/session";
import { fmtDate, isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { saveClosingAction } from "../closing-actions";

export const metadata = { title: "Cash closing" };

const TONE = { over: "amber", short: "red", balanced: "green" } as const;

function Diff({ counted, float, expected }: { counted: number; float: number; expected: number }) {
  const d = closingDifference(counted, float, expected);
  return <Badge tone={TONE[d.state]}>{d.state === "balanced" ? d.label : `${d.label} ${rm(Math.abs(d.cents))}`}</Badge>;
}

const plain = (cents: number) => (cents / 100).toFixed(2);

export default async function Closing({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const today = myNow().date;
  const date = isDate(p.date) && p.date <= today ? p.date : today;
  const [takings, saved, history] = await Promise.all([
    counterTakings(ctx.outlet.id, date),
    q1<any>("SELECT * FROM cash_closings WHERE outlet_id = $1 AND date = $2", [ctx.outlet.id, date]),
    recentClosings(ctx.outlet.id, 30),
  ]);
  const conn = await syncPos(ctx.business.id);
  const pos = conn?.status === "connected" ? await posDay(ctx.business.id, date, conn.online_tender) : null;
  const stale = saved && saved.expected_cents !== takings.cashCents;
  return (
    <>
      <PageHeader title="Cash closing" sub={`${ctx.outlet.name}, ${fmtDate(date)}. Count the till at the end of the day and check it against the counter sales.`}>
        <form method="get" className="flex items-end gap-2">
          <Field label="Date"><input type="date" name="date" defaultValue={date} max={today} required className="bk-input" /></Field>
          <button className="bk-btn-ghost">Show</button>
        </form>
        <PrintButton />
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Takings for the day" sub="Counter sales by payment method, then bookings paid online.">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-900 dark:bg-blue-950">
            <div className="text-xs font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">Expected cash in the till</div>
            <div className="mt-1 break-words text-2xl font-bold text-zinc-950 dark:text-white">{rm(takings.cashCents)}</div>
            <div className="bk-muted mt-1 text-xs">Cash sales only. Your opening float is on top of this.</div>
          </div>
          {takings.totalCents - takings.cashCents > 0 ? (
            <p className="mt-3 rounded-xl border border-zinc-200 px-4 py-3 text-sm text-zinc-800 dark:border-zinc-800 dark:text-zinc-200">
              <strong>{rm(takings.totalCents - takings.cashCents)}</strong> more was taken by DuitNow QR, card or bank transfer. That money goes to your bank, not the till, so it is not part of the cash count.{takings.cashCents === 0 ? " No sale on this day was paid in cash, so the till should hold only your float." : ""}
            </p>
          ) : null}
          <dl className="mt-4 divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
            {takings.byMethod.map((m) => (
              <div key={m.key} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-zinc-800 dark:text-zinc-200">{m.label} <span className="bk-muted text-xs">({m.count} payment{m.count === 1 ? "" : "s"})</span></dt>
                <dd className="font-semibold text-zinc-950 dark:text-white">{rm(m.cents)}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="font-bold text-zinc-950 dark:text-white">Total at the counter</dt>
              <dd className="font-bold text-zinc-950 dark:text-white">{rm(takings.totalCents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-zinc-800 dark:text-zinc-200">Paid online <span className="bk-muted text-xs">({takings.onlineCount} payment{takings.onlineCount === 1 ? "" : "s"}, not in the till)</span></dt>
              <dd className="font-semibold text-zinc-950 dark:text-white">{rm(takings.onlineCents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="font-bold text-zinc-950 dark:text-white">Total for the day</dt>
              <dd className="font-bold text-zinc-950 dark:text-white">{rm(takings.dayCents)}</dd>
            </div>
          </dl>
          {pos ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-900 dark:bg-emerald-950">
              <p className="font-bold text-zinc-950 dark:text-white">Already in your POS <Badge tone="amber">Demo</Badge></p>
              <p className="mt-1 text-zinc-800 dark:text-zinc-200">{pos.paid.length} paid order{pos.paid.length === 1 ? "" : "s"} worth <strong>{rm(pos.totalCents)}</strong> for this day {pos.paid.length === 1 ? "is" : "are"} in the POS, so there is no total to add by hand.{pos.open.length ? ` ${pos.open.length} more ${pos.open.length === 1 ? "is" : "are"} waiting for payment at the POS.` : ""}{pos.queued.length ? ` ${pos.queued.length} ${pos.queued.length === 1 ? "is" : "are"} waiting to be sent.` : ""}</p>
              <p className="mt-2"><Link className="bk-link" href="/portal/integrations/pos">Open the POS screen</Link></p>
            </div>
          ) : <p className="bk-muted mt-3 text-xs">Using another POS for food, drinks or retail? Add the total for the day to that POS tally as one line. Only the cash figure belongs in the drawer count.</p>}
          {saved ? (
            <div className="mt-4 rounded-xl border border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-zinc-950 dark:text-white">Saved closing</span>
                <Diff counted={saved.counted_cents} float={saved.float_cents} expected={saved.expected_cents} />
              </div>
              <p className="bk-muted mt-1 break-words">
                Counted {rm(saved.counted_cents)}, less float {rm(saved.float_cents)}, against expected cash {rm(saved.expected_cents)}.{saved.by_name ? ` Closed by ${saved.by_name}.` : ""}
              </p>
              {saved.note ? <p className="mt-1 break-words text-zinc-800 dark:text-zinc-200">Note: {saved.note}</p> : null}
              {stale ? <p className="mt-2 font-semibold text-amber-700 dark:text-amber-400">Cash sales changed after this closing was saved. Save it again to update the figures.</p> : null}
            </div>
          ) : <p className="bk-muted mt-4 text-sm">This day has not been closed yet.</p>}
        </Card>
        <Card title={saved ? "Update the closing" : "Close the day"} className="no-print">
          <form action={saveClosingAction} className="space-y-3">
            <input type="hidden" name="date" value={date} />
            <Field label="Opening float (RM)" hint="Cash that was in the till before the first sale."><input name="float" inputMode="decimal" className="bk-input" placeholder="0.00" defaultValue={saved ? plain(saved.float_cents) : ""} /></Field>
            <Field label="Cash counted (RM)" hint="Everything in the till now, float included."><input name="counted" inputMode="decimal" required className="bk-input" placeholder="0.00" defaultValue={saved ? plain(saved.counted_cents) : ""} /></Field>
            <Field label="Note"><textarea name="note" rows={2} maxLength={300} className="bk-input" placeholder="Anything to explain a difference" defaultValue={saved?.note ?? ""} /></Field>
            <p className="bk-muted text-xs">Difference = cash counted, less the float, less expected cash.</p>
            <Submit>{saved ? "Save again" : "Save closing"}</Submit>
          </form>
        </Card>
      </div>
      <Card title="Last 30 closings" className="mt-5">
        {history.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>Date</th><th>Expected</th><th>Counted</th><th>Float</th><th>Difference</th><th>By</th><th>Note</th></tr></thead><tbody>
            {history.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap font-semibold"><a href={`/portal/closing?date=${c.date}`} className="bk-pill">{fmtDate(c.date)}</a></td>
                <td>{rm(c.expected_cents)}</td><td>{rm(c.counted_cents)}</td><td>{rm(c.float_cents)}</td>
                <td className="whitespace-nowrap"><Diff counted={c.counted_cents} float={c.float_cents} expected={c.expected_cents} /></td>
                <td>{c.by_name}</td><td className="max-w-[16rem] break-words">{c.note}</td>
              </tr>
            ))}
          </tbody></table></TableWrap>
        ) : <p className="bk-muted text-sm">No closings saved yet.</p>}
      </Card>
    </>
  );
}
