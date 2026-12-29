import { industryOf } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { GRID, intervalsFor } from "@/lib/booking";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import { addDays, fmtDate, fmtTime, hhmm, isDate, myNow } from "@/lib/util";
import Link from "next/link";
import { closureAction, removeClosureAction } from "../ops-actions";

export const metadata = { title: "Calendar" };

const TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  confirmed: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  checked_in: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  completed: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
};

export default async function CalendarPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const date = isDate(p.date) ? p.date : myNow().date;
  const [resources, bookings, closures] = await Promise.all([
    q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>(
      `SELECT b.id, b.code, b.resource_id, b.start_min, b.end_min, b.status, b.service_name, c.name AS customer_name
       FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id
       WHERE b.outlet_id = $1 AND b.date = $2 AND b.status IN ('pending','confirmed','checked_in','completed')`,
      [ctx.outlet.id, date]
    ),
    q<any>("SELECT * FROM closures WHERE outlet_id = $1 AND date = $2", [ctx.outlet.id, date]),
  ]);
  const hours = intervalsFor(ctx.outlet, date);
  const step = Math.max(GRID, Math.min(60, ctx.outlet.slot_minutes));
  const open = hours.length ? Math.min(...hours.map((h) => h[0])) : 0;
  const close = hours.length ? Math.max(...hours.map((h) => h[1])) : 0;
  const rows: number[] = [];
  for (let m = open; m < close; m += step) rows.push(m);
  const at = (rid: string, m: number) => bookings.find((b) => b.resource_id === rid && b.start_min < m + step && b.end_min > m);
  const blocked = (rid: string, m: number) => closures.find((c) => c.resource_id === rid && c.start_min < m + step && c.end_min > m);
  return (
    <>
      <PageHeader title="Calendar" sub={fmtDate(date)}>
        <Link className="bk-btn-ghost" href={`/portal/calendar?date=${addDays(date, -1)}`}>Previous</Link>
        <Link className="bk-btn-ghost" href="/portal/calendar">Today</Link>
        <Link className="bk-btn-ghost" href={`/portal/calendar?date=${addDays(date, 1)}`}>Next</Link>
        <form className="flex gap-2"><input type="date" name="date" defaultValue={date} aria-label="Go to date" className="bk-input !w-auto" /><button className="bk-btn-ghost">Go</button></form>
        <Link className="bk-btn-ghost" href={`/portal/bookings/new?date=${date}`}>New booking</Link>
        <Link className="bk-btn" href={`/portal/bookings/new?date=${myNow().date}&time=${hhmm(Math.floor(myNow().minutes / 15) * 15)}`}>Walk-in now</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card>
        {!hours.length ? (
          <p className="bk-muted text-sm">The outlet is closed on this day. Change opening hours in Services.</p>
        ) : !resources.length ? (
          <p className="bk-muted text-sm">Add something to book first, in Services.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-separate border-spacing-1 text-xs">
              <thead><tr><th className="w-16 text-left font-semibold text-zinc-500">Time</th>{resources.map((r) => <th key={r.id} className="px-2 py-1 text-left font-bold text-zinc-900 dark:text-white">{r.name}{r.online === false ? <span className="bk-muted block text-[11px] font-semibold">Walk-in only</span> : null}</th>)}</tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m}>
                    <th scope="row" className="whitespace-nowrap pr-2 text-left align-top font-semibold text-zinc-500">{fmtTime(m)}</th>
                    {resources.map((r) => {
                      const b = at(r.id, m);
                      const c = !b ? blocked(r.id, m) : null;
                      if (b) return <td key={r.id} className={`rounded-lg px-2 py-2 ${TONE[b.status] ?? ""}`}><Link href={`/portal/bookings?date=${date}&q=${b.code}`} className="block"><span className="block font-bold">{b.customer_name ?? "Guest"}</span><span className="opacity-80">{b.service_name}</span></Link></td>;
                      if (c) return <td key={r.id} className="rounded-lg bg-zinc-200 px-2 py-2 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{c.reason || "Blocked"}</td>;
                      return <td key={r.id} className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800"><Link href={`/portal/bookings/new?date=${date}&time=${hhmm(m)}&resource=${r.id}`} className="block px-2 py-2 text-zinc-400 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-950">Free</Link></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {atLeast(ctx, "manager") && resources.length ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Card title="Block a time" sub="For maintenance, private events or breaks. Blocked time cannot be booked.">
            <form action={closureAction} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="date" value={date} />
              <Field label={industryOf(ctx.outlet).unit}><select name="resource" className="bk-input">{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
              <Field label="Reason"><input name="reason" className="bk-input" maxLength={120} placeholder="Maintenance" /></Field>
              <Field label="From"><input name="from" type="time" step={900} required className="bk-input" /></Field>
              <Field label="To"><input name="to" type="time" step={900} required className="bk-input" /></Field>
              <div className="sm:col-span-2"><Submit>Block time</Submit></div>
            </form>
          </Card>
          <Card title="Blocks on this day">
            {closures.length ? (
              <ul className="space-y-2 text-sm">
                {closures.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3">
                    <span>{resources.find((r) => r.id === c.resource_id)?.name}: {fmtTime(c.start_min)} to {fmtTime(c.end_min)} <span className="bk-muted">· {c.reason}</span></span>
                    <form action={removeClosureAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="date" value={date} /><Submit className="bk-btn-danger">Remove</Submit></form>
                  </li>
                ))}
              </ul>
            ) : <p className="bk-muted text-sm">No blocked time.</p>}
          </Card>
        </div>
      ) : null}
    </>
  );
}
