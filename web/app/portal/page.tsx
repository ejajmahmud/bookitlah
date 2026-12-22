import { CopyButton } from "@/components/client";
import { Bars, Card, Empty, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { daySummary, lowStock, revenueSeries } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { addDays, appUrl, fmtDate, fmtTime, myNow, rm } from "@/lib/util";
import Link from "next/link";

export default async function Overview({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const today = myNow().date;
  const one = [ctx.outlet];
  const [sum, week, stock, upcoming] = await Promise.all([
    daySummary(one, today),
    revenueSeries([ctx.outlet.id], addDays(today, -6), today),
    lowStock([ctx.outlet.id]),
    q<any>(
      `SELECT b.id, b.code, b.start_min, b.service_name, b.status, b.price_cents, b.paid_cents, r.name AS resource_name, c.name AS customer_name
       FROM bookings b JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
       WHERE b.outlet_id = $1 AND b.date = $2 AND b.status IN ('pending','confirmed','checked_in') ORDER BY b.start_min LIMIT 12`,
      [ctx.outlet.id, today]
    ),
  ]);
  const link = `${appUrl()}/v/${ctx.outlet.slug}`;
  return (
    <>
      <PageHeader title={`Today at ${ctx.outlet.name}`} sub={fmtDate(today)}>
        <Link href="/portal/bookings/new" className="bk-btn">New booking</Link>
        <Link href="/portal/pos" className="bk-btn-ghost">Open POS</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err ?? (p.denied ? "Your role does not have access to that page." : undefined)} />
      {ctx.business.plan === "launch" && !ctx.outlet.gateway_active ? (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Your booking page is not open yet. Founding venues take payment online, so <Link href="/portal/settings" className="font-bold underline">connect your HitPay account</Link> to start taking bookings.
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Bookings today" value={sum.bookings} hint={`${sum.arrived} arrived, ${sum.pending} awaiting payment`} />
        <Stat label="Received today" value={rm(sum.revenue)} hint={`${rm(sum.online)} online, ${rm(sum.counter)} counter`} />
        <Stat label="Slots filled" value={`${sum.occupancy}%`} hint="Of today's bookable time" />
        <Stat label="Cancelled or no-show" value={sum.cancelled + sum.no_shows} hint={`${sum.no_shows} no-show`} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Coming up today" className="xl:col-span-2" actions={<Link href="/portal/calendar" className="bk-link text-sm">Calendar</Link>}>
          {upcoming.length ? (
            <TableWrap>
              <table className="bk-table">
                <thead><tr><th>Time</th><th>Customer</th><th>Service</th><th>Where</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>
                  {upcoming.map((b) => (
                    <tr key={b.id}>
                      <td className="font-semibold">{fmtTime(b.start_min)}</td><td>{b.customer_name ?? "Guest"}</td><td>{b.service_name}</td><td>{b.resource_name}</td>
                      <td>{rm(Math.max(0, b.price_cents - b.paid_cents))}</td><td><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <Empty title="No bookings left today">Share your booking link to fill the day.</Empty>
          )}
        </Card>
        <div className="space-y-5">
          <Card title="Your booking link" sub="Share it on Instagram, Google and WhatsApp.">
            <p className="break-all rounded-lg bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">{link}</p>
            <div className="mt-3 flex gap-2"><CopyButton text={link} label="Copy link" /><a className="bk-btn-ghost bk-btn-sm" href={link} target="_blank" rel="noopener noreferrer">Open</a></div>
            {ctx.business.plan === "launch" && !ctx.outlet.gateway_active ? <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-400">The link works once HitPay is connected.</p> : null}
            {!ctx.outlet.published ? <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-400">This outlet is hidden. Publish it in Settings.</p> : null}
          </Card>
          <Card title="Low stock">
            {stock.length ? <ul className="space-y-1.5 text-sm">{stock.map((s) => <li key={s.id} className="flex justify-between"><span>{s.name}</span><span className="font-bold text-red-600">{s.stock} left</span></li>)}</ul> : <p className="bk-muted text-sm">Nothing is running low.</p>}
          </Card>
        </div>
      </div>
      <Card title="Money received, last 7 days" className="mt-5">
        <Bars rows={week.map((d) => ({ label: fmtDate(d.date).slice(0, 11), value: d.revenue }))} format={rm} />
      </Card>
    </>
  );
}
