import { CopyButton } from "@/components/client";
import { Delta, LineChart, Sparkline } from "@/components/charts";
import { Badge, Card, Empty, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { topInsight } from "@/lib/insights";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { daySummary, lowStock, revenueSeries } from "@/lib/reports";
import { atLeast, portalCtx } from "@/lib/session";
import { addDays, appUrl, fmtDate, fmtTime, myNow, rm } from "@/lib/util";
import Link from "next/link";

export default async function Overview({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const today = myNow().date;
  const one = [ctx.outlet];
  const [sum, week, stock, upcoming] = await Promise.all([
    daySummary(one, today),
    revenueSeries([ctx.outlet.id], addDays(today, -13), today),
    lowStock([ctx.outlet.id]),
    q<any>(
      `SELECT b.id, b.code, b.start_min, b.service_name, b.status, b.price_cents, b.paid_cents, r.name AS resource_name, c.name AS customer_name
       FROM bookings b JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
       WHERE b.outlet_id = $1 AND b.date = $2 AND b.status IN ('pending','confirmed','checked_in') ORDER BY b.start_min LIMIT 12`,
      [ctx.outlet.id, today]
    ),
  ]);
  // Two weeks of history: this week is drawn, last week is the comparison.
  const thisWeek = week.slice(7);
  const lastWeek = week.slice(0, 7);
  const sumOf = (rows: typeof week, k: "revenue" | "bookings") => rows.reduce((t, d) => t + d[k], 0);
  const insight = atLeast(ctx, "manager") ? await topInsight(ctx.business, ctx.outlet).catch(() => null) : null;
  const link = `${appUrl()}/v/${ctx.outlet.slug}`;
  const setup = (await q<any>(
    `SELECT (SELECT COUNT(*)::int FROM bookings WHERE outlet_id = $1) AS bookings,
            (SELECT COUNT(*)::int FROM members WHERE business_id = $2 AND active AND role <> 'owner') AS staff,
            (SELECT COUNT(*)::int FROM payments WHERE outlet_id = $1 AND status = 'refund_due') AS refunds_due`,
    [ctx.outlet.id, ctx.business.id]
  ))[0];
  const o = ctx.outlet;
  const steps: { done: boolean; label: string; href: string }[] = [
    { done: Boolean(o.address && o.phone), label: "Add your address and counter phone", href: "/portal/settings" },
    { done: Boolean(o.description) && !String(o.cover_image).startsWith("/images/"), label: "Add a description and your own cover photo", href: "/portal/settings" },
    { done: true, label: "Check your services, prices and opening hours", href: "/portal/services" },
    { done: Boolean(o.gateway_active), label: "Connect HitPay to take payment online", href: "/portal/settings" },
    { done: setup.staff > 0, label: "Add your staff", href: "/portal/staff" },
    { done: setup.bookings > 0, label: "Take your first booking", href: "/portal/bookings/new" },
  ];
  const left = steps.filter((x) => !x.done);
  return (
    <>
      <PageHeader title={`Today at ${ctx.outlet.name}`} sub={fmtDate(today)}>
        <Link href="/portal/bookings/new" className="bk-btn">New booking</Link>
        <Link href="/portal/pos" className="bk-btn-ghost">Open POS</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err ?? (p.denied ? "Your role does not have access to that page." : undefined)} />
      {ctx.business.plan === "launch" && !ctx.outlet.gateway_active ? (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Your booking page is not open yet. Founding venues take payment online, so <Link href="/portal/settings" className="bk-pill">connect your HitPay account</Link> to start taking bookings.
        </div>
      ) : null}
      {setup.refunds_due > 0 && atLeast(ctx, "manager") ? (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {setup.refunds_due} refund{setup.refunds_due === 1 ? " is" : "s are"} waiting to be sent to customers. <Link href="/portal/refunds" className="bk-pill">Review refunds</Link>
        </div>
      ) : null}
      {left.length && atLeast(ctx, "manager") ? (
        <Card title="Finish setting up" sub={`${steps.length - left.length} of ${steps.length} done`} className="mb-5">
          <ul className="grid gap-2 sm:grid-cols-2">
            {steps.map((x) => (
              <li key={x.label}>
                <Link href={x.href} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${x.done ? "border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-500" : "border-blue-200 bg-blue-50 font-semibold text-blue-900 hover:border-blue-400 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200"}`}>
                  <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.done ? "bg-emerald-600 text-white" : "border-2 border-blue-400"}`}>{x.done ? "✓" : ""}</span>
                  <span className={x.done ? "line-through" : ""}>{x.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Bookings today" value={sum.bookings} hint={`${sum.arrived} arrived, ${sum.pending} awaiting payment`} extra={<Sparkline values={thisWeek.map((d) => d.bookings)} label="Bookings over the last 7 days" />} />
        <Stat label="Received today" value={rm(sum.revenue)} hint={`${rm(sum.online)} online, ${rm(sum.counter)} counter`} extra={<Sparkline values={thisWeek.map((d) => d.revenue)} color={1} label="Money received over the last 7 days" />} />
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
      {insight ? (
        <Card className="mt-5 border-blue-200 dark:border-blue-900" title="Worth a look" actions={<Link href="/portal/insights" className="bk-link text-sm">All insights</Link>}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-bold text-zinc-950 dark:text-white"><Badge tone={insight.severity === "action" ? "amber" : insight.severity === "opportunity" ? "blue" : "zinc"}>{insight.severity === "action" ? "Needs action" : insight.severity === "opportunity" ? "Opportunity" : "Good to know"}</Badge>{insight.title}</p>
              <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{insight.detail}</p>
            </div>
            {insight.action ? <Link href={insight.action.href} className="bk-btn bk-btn-sm shrink-0">{insight.action.label}</Link> : null}
          </div>
        </Card>
      ) : null}
      <Card title="Last 7 days" className="mt-5" actions={atLeast(ctx, "manager") ? <Link href="/portal/reports" className="bk-link text-sm">Full reports</Link> : undefined}>
        <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3">
          <div><div className="bk-muted text-xs font-semibold uppercase tracking-wide">Received</div><div className="text-2xl font-bold text-zinc-950 dark:text-white">{rm(sumOf(thisWeek, "revenue"))}</div><Delta current={sumOf(thisWeek, "revenue")} previous={sumOf(lastWeek, "revenue")} label="vs the week before" /></div>
          <div><div className="bk-muted text-xs font-semibold uppercase tracking-wide">Bookings</div><div className="text-2xl font-bold text-zinc-950 dark:text-white">{sumOf(thisWeek, "bookings")}</div><Delta current={sumOf(thisWeek, "bookings")} previous={sumOf(lastWeek, "bookings")} label="vs the week before" /></div>
        </div>
        <LineChart data={thisWeek.map((d) => ({ date: d.date, value: d.revenue, value2: d.online }))} series={["All money received", "Paid online"]} unit="rm" label="Money received each day over the last 7 days" />
      </Card>
    </>
  );
}
