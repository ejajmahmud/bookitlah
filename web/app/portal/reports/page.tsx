import Link from "next/link";
import type { ReactNode } from "react";
import { BarChart, Delta, Donut, Heatmap, LineChart, Sparkline } from "@/components/charts";
import { PrintButton } from "@/components/client";
import { Badge, Bars, Card, Empty, PageHeader, Stat, TableWrap } from "@/components/ui";
import {
  bookingHeatmap,
  bookingsBySource,
  bookingsByStatus,
  clampRange,
  customerMetrics,
  dailySeries,
  daysIn,
  leadTime,
  occupancyByDay,
  outletComparison,
  periodComparison,
  previousRange,
  productSales,
  promoUsage,
  resourceUtilisation,
  revenueByMethod,
  servicePerformance,
  staffSales,
} from "@/lib/analytics";
import { type Search, sp } from "@/lib/form";
import { hasFeature } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { addDays, fmtDate, isDate, myNow, rm } from "@/lib/util";

export const metadata = { title: "Reports" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "bookings", label: "Bookings" },
  { id: "customers", label: "Customers" },
  { id: "services", label: "Services and courts" },
  { id: "staff", label: "Staff" },
  { id: "products", label: "Products" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const METHOD_LABEL: Record<string, string> = {
  cash: "Cash",
  duitnow_qr: "DuitNow QR",
  card: "Card",
  bank_transfer: "Bank transfer",
  fpx: "FPX online banking",
  online: "Online payment",
  other: "Other",
};
const SOURCE_LABEL: Record<string, string> = { online: "Online", counter: "Counter", counter_qr: "Counter QR", whatsapp: "WhatsApp", api: "API" };
const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  checked_in: "Checked in",
  completed: "Completed",
  pending: "Awaiting payment",
  cancelled: "Cancelled",
  no_show: "No-show",
  expired: "Expired",
};

const words = (s: string) => {
  const t = s.replace(/_/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "Other";
};

function Kpi({ label, value, current, previous, invert, hint, spark, color = 0 }: { label: string; value: ReactNode; current: number; previous: number; invert?: boolean; hint?: string; spark: number[]; color?: number }) {
  return (
    <div className="bk-card flex break-inside-avoid flex-col">
      <div className="bk-muted text-[11px] font-semibold uppercase tracking-wide sm:text-xs">{label}</div>
      <div className="mt-1 break-words text-xl font-bold tabular-nums text-zinc-950 sm:text-2xl dark:text-white">{value}</div>
      <div className="mt-1.5">
        <Delta current={current} previous={previous} invert={invert} />
      </div>
      {hint ? <div className="bk-muted mt-1 text-xs">{hint}</div> : null}
      <div className="mt-auto pt-3">
        <Sparkline values={spark} color={color} />
      </div>
    </div>
  );
}

function Meter({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2">
      <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="h-2 w-20 shrink-0 overflow-hidden rounded-full sm:w-28" aria-hidden="true">
        <rect width="100" height="8" className="fill-zinc-100 dark:fill-zinc-800" />
        <rect width={Math.max(0, Math.min(100, pct))} height="8" className="fill-blue-600 dark:fill-blue-500" />
      </svg>
      <span className="font-semibold tabular-nums">{pct}%</span>
    </div>
  );
}

const num = "text-right tabular-nums";
const CARD = "break-inside-avoid";

export default async function Reports({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const now = myNow();
  const today = now.date;
  const wantedFrom = isDate(p.from) ? p.from : addDays(today, -29);
  const { from, to } = clampRange(wantedFrom, isDate(p.to) && p.to >= wantedFrom ? p.to : today);
  const tab: Tab = TABS.some((t) => t.id === p.tab) ? (p.tab as Tab) : "overview";

  // The outlets come from portalCtx only, so a report can never reach another business.
  const canAll = ctx.outlets.length > 1 && hasFeature(ctx.business, "multi_outlet");
  const all = canAll && p.all === "1";
  const outlets: any[] = all ? ctx.outlets : [ctx.outlet];
  const ids: string[] = outlets.map((o) => o.id);

  const href = (o: { tab?: Tab; from?: string; to?: string; all?: boolean }) => {
    const u = new URLSearchParams({ from: o.from ?? from, to: o.to ?? to });
    if ((o.tab ?? tab) !== "overview") u.set("tab", o.tab ?? tab);
    if (o.all ?? all) u.set("all", "1");
    return `/portal/reports?${u.toString()}`;
  };
  const monthStart = `${now.month}-01`;
  const lastMonthEnd = addDays(monthStart, -1);
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "7 days", from: addDays(today, -6), to: today },
    { label: "30 days", from: addDays(today, -29), to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { label: "90 days", from: addDays(today, -89), to: today },
  ];

  const prev = previousRange(from, to);
  const [cmp, series, occ, occPrev] = await Promise.all([
    periodComparison(ids, from, to),
    dailySeries(ids, from, to),
    occupancyByDay(outlets, from, to),
    occupancyByDay(outlets, prev.from, prev.to),
  ]);
  const cur = cmp.current;
  const was = cmp.previous;
  const lost = cur.cancelled + cur.noShows;
  const qs = `from=${from}&to=${to}${all ? "&all=1" : ""}`;
  const days = daysIn(from, to);
  const scope = all ? `All ${ctx.outlets.length} outlets` : ctx.outlet.name;

  let body: ReactNode = null;

  if (tab === "overview") {
    const [methods, sources, compare] = await Promise.all([revenueByMethod(ids, from, to), bookingsBySource(ids, from, to), all ? outletComparison(outlets, from, to) : Promise.resolve([])]);
    body = (
      <>
        <div className="grid gap-5 xl:grid-cols-3">
          <Card title="Money received by day" sub="Paid online and paid at the counter" className={`xl:col-span-2 ${CARD}`}>
            <LineChart label="Money received by day, online and counter" unit="rm" series={["Online", "Counter"]} data={series.map((d) => ({ date: d.date, value: d.online, value2: d.counter }))} />
          </Card>
          <Card title="How people paid" className={CARD}>
            <Donut label="Money received by payment method" unit="rm" centerLabel="Received" data={methods.map((m) => ({ label: METHOD_LABEL[m.method] ?? words(m.method), value: m.cents }))} />
          </Card>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <Card title="Bookings by day" sub="Confirmed, checked in or completed" className={`xl:col-span-2 ${CARD}`}>
            <BarChart label="Bookings kept by day" dates data={series.map((d) => ({ label: d.date, value: d.bookings }))} />
          </Card>
          <Card title="Where bookings came from" className={CARD}>
            <Donut label="Bookings by source" centerLabel="Bookings" data={sources.map((s) => ({ label: SOURCE_LABEL[s.source] ?? words(s.source), value: s.bookings }))} />
          </Card>
        </div>
        {all ? (
          <Card title="Outlet comparison" sub={`${fmtDate(from)} to ${fmtDate(to)}`} className={`mt-5 ${CARD}`}>
            <TableWrap>
              <table className="bk-table">
                <thead>
                  <tr>
                    <th>Outlet</th>
                    <th className={num}>Money received</th>
                    <th className={num}>Online</th>
                    <th className={num}>Counter</th>
                    <th className={num}>Bookings</th>
                    <th className={num}>Cancelled</th>
                    <th className={num}>No-shows</th>
                    <th>Occupancy</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.map((o) => (
                    <tr key={o.id}>
                      <td className="font-semibold">{o.name}</td>
                      <td className={num}>{rm(o.revenue)}</td>
                      <td className={num}>{rm(o.online)}</td>
                      <td className={num}>{rm(o.counter)}</td>
                      <td className={num}>{o.bookings}</td>
                      <td className={num}>{o.cancelled}</td>
                      <td className={num}>{o.noShows}</td>
                      <td><Meter pct={o.occupancy} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        ) : null}
      </>
    );
  } else if (tab === "bookings") {
    const [statuses, sources, heat, lead, promos] = await Promise.all([bookingsByStatus(ids, from, to), bookingsBySource(ids, from, to), bookingHeatmap(ids, from, to), leadTime(ids, from, to), promoUsage(ids, from, to)]);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Cancellation rate" value={`${cur.cancelRate}%`} hint={`${cur.cancelled} cancelled`} />
          <Stat label="No-show rate" value={`${cur.noShowRate}%`} hint={`${cur.noShows} did not turn up`} />
          <Stat label="Booked ahead by" value={`${lead.avgDays} days`} hint="Average time between booking and visit" />
          <Stat label="Awaiting payment" value={cur.pending} hint="Held but not yet paid" />
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <Card title="Busiest times" sub="Bookings by weekday and starting hour, Malaysia time" className={`xl:col-span-2 ${CARD}`}>
            <Heatmap label="Bookings by weekday and starting hour" cells={heat} />
          </Card>
          <Card title="What happened to bookings" className={CARD}>
            <Donut label="Bookings by status" centerLabel="Bookings" data={statuses.map((s) => ({ label: STATUS_LABEL[s.status] ?? words(s.status), value: s.bookings }))} />
          </Card>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <Card title="Occupancy by day" sub="Booked time as a share of the time that could be booked" className={`xl:col-span-2 ${CARD}`}>
            <LineChart label="Occupancy by day" unit="percent" data={occ.days.map((d) => ({ date: d.date, value: d.pct }))} />
          </Card>
          <Card title="Where bookings came from" className={CARD}>
            <Donut label="Bookings by source" centerLabel="Bookings" data={sources.map((s) => ({ label: SOURCE_LABEL[s.source] ?? words(s.source), value: s.bookings }))} />
          </Card>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Card title="How far ahead people book" className={CARD}>
            <BarChart
              label="Bookings by how far ahead they were made"
              height={180}
              data={[
                { label: "Same day", value: lead.sameDay },
                { label: "1 to 2 days", value: lead.oneToTwoDays },
                { label: "3 to 7 days", value: lead.threeToSevenDays },
                { label: "Over a week", value: lead.overAWeek },
              ]}
            />
          </Card>
          <Card title="Promo codes used" className={CARD}>
            {promos.length ? (
              <TableWrap>
                <table className="bk-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th className={num}>Uses</th>
                      <th className={num}>Discount given</th>
                      <th className={num}>Booking value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {promos.map((c) => (
                      <tr key={c.code}>
                        <td className="font-semibold">{c.code}</td>
                        <td className={num}>{c.uses}</td>
                        <td className={num}>{rm(c.discount_cents)}</td>
                        <td className={num}>{rm(c.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <Empty title="No promo codes used">Bookings made with a promo code in this period will show here.</Empty>
            )}
          </Card>
        </div>
      </>
    );
  } else if (tab === "customers") {
    const c = await customerMetrics(ids, from, to);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Customers seen" value={c.active} hint={`${c.visits} visits in total`} />
          <Stat label="New customers" value={c.fresh} hint="First visit was in this period" />
          <Stat label="Repeat rate" value={`${c.repeatRate}%`} hint={`${c.repeaters} have visited more than once`} />
          <Stat label="Spend per visit" value={rm(c.avgSpendPerVisit)} hint="Money received divided by visits" />
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <Card title="New and returning" className={CARD}>
            <Donut label="New and returning customers" centerLabel="Customers" data={[{ label: "New", value: c.fresh }, { label: "Returning", value: c.returning }]} />
          </Card>
          <Card title="Top 10 customers by spend" className={`xl:col-span-2 ${CARD}`}>
            {c.top.length ? (
              <TableWrap>
                <table className="bk-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Phone</th>
                      <th className={num}>Visits</th>
                      <th className={num}>Spent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.top.map((t) => (
                      <tr key={t.id}>
                        <td className="font-semibold">
                          <Link className="bk-link" href={`/portal/customers/${t.id}`}>{t.name}</Link>
                        </td>
                        <td className="whitespace-nowrap">{t.phone ? `+${t.phone}` : ""}</td>
                        <td className={num}>{t.visits}</td>
                        <td className={num}>{rm(t.spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <Empty title="No customer payments yet">Customers who pay in this period will be ranked here.</Empty>
            )}
          </Card>
        </div>
      </>
    );
  } else if (tab === "services") {
    const [services, units] = await Promise.all([servicePerformance(ids, from, to), resourceUtilisation(outlets, from, to)]);
    body = (
      <>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Booking value by service" className={CARD}>
            {services.length ? <Bars rows={services.slice(0, 8).map((s) => ({ label: s.name, value: s.revenue }))} format={rm} /> : <p className="bk-muted text-sm">No bookings in this period.</p>}
          </Card>
          <Card title="Service performance" className={CARD}>
            {services.length ? (
              <TableWrap>
                <table className="bk-table">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th className={num}>Bookings</th>
                      <th className={num}>Value</th>
                      <th className={num}>Average price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map((s) => (
                      <tr key={s.name}>
                        <td className="font-semibold">{s.name}</td>
                        <td className={num}>{s.bookings}</td>
                        <td className={num}>{rm(s.revenue)}</td>
                        <td className={num}>{rm(s.avg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <Empty title="No bookings in this period" />
            )}
          </Card>
        </div>
        <Card title="Courts, chairs and stations in use" sub="Hours booked as a share of the hours the outlet was open" className={`mt-5 ${CARD}`}>
          {units.length ? (
            <TableWrap>
              <table className="bk-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    {all ? <th>Outlet</th> : null}
                    <th className={num}>Bookings</th>
                    <th className={num}>Hours booked</th>
                    <th className={num}>Hours open</th>
                    <th>In use</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u) => (
                    <tr key={u.id}>
                      <td className="font-semibold">{u.name}</td>
                      {all ? <td>{u.outlet}</td> : null}
                      <td className={num}>{u.bookings}</td>
                      <td className={num}>{u.hours}</td>
                      <td className={num}>{u.bookableHours}</td>
                      <td><Meter pct={u.pct} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <Empty title="Nothing to book yet">Add a court, chair or station to see how much it is used.</Empty>
          )}
        </Card>
      </>
    );
  } else if (tab === "staff") {
    const staff = await staffSales(ids, from, to);
    body = staff.length ? (
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Counter sales by staff" className={CARD}>
          <Bars rows={staff.slice(0, 10).map((s) => ({ label: s.name, value: s.sales_cents }))} format={rm} />
        </Card>
        <Card title="Staff sales and bookings" className={CARD}>
          <TableWrap>
            <table className="bk-table">
              <thead>
                <tr>
                  <th>Staff</th>
                  <th className={num}>Sales</th>
                  <th className={num}>Receipts</th>
                  <th className={num}>Items</th>
                  <th className={num}>Bookings</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold">{s.name}</td>
                    <td className={num}>{rm(s.sales_cents)}</td>
                    <td className={num}>{s.orders}</td>
                    <td className={num}>{s.items}</td>
                    <td className={num}>{s.bookings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </div>
    ) : (
      <Empty title="No staff sales in this period">Sales rung up at the counter and bookings assigned to a staff member will show here.</Empty>
    );
  } else {
    const products = await productSales(ids, from, to);
    body = products.length ? (
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Best sellers by quantity" className={CARD}>
          <Bars rows={products.slice(0, 10).map((x) => ({ label: x.name, value: x.qty }))} />
        </Card>
        <Card title="Product sales" className={CARD}>
          <TableWrap>
            <table className="bk-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className={num}>Sold</th>
                  <th className={num}>Sales</th>
                  <th className={num}>Stock left</th>
                </tr>
              </thead>
              <tbody>
                {products.map((x) => (
                  <tr key={x.id}>
                    <td className="font-semibold">{x.name}</td>
                    <td className={num}>{x.qty}</td>
                    <td className={num}>{rm(x.revenue)}</td>
                    <td className={`${num} whitespace-nowrap`}>
                      {x.stock} {x.low ? <Badge tone="amber">Low</Badge> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </div>
    ) : (
      <Empty title="No products sold in this period">Products sold at the counter will show here with the stock left.</Empty>
    );
  }

  return (
    <>
      <PageHeader title="Reports" sub={`${scope}, ${fmtDate(from)} to ${fmtDate(to)} (${days} ${days === 1 ? "day" : "days"})`}>
        <a className="bk-btn" href={`/portal/reports/export?kind=sales&${qs}`}>Sales CSV</a>
        <a className="bk-btn-ghost" href={`/portal/reports/export?kind=bookings&${qs}`}>Bookings CSV</a>
        <a className="bk-btn-ghost" href={`/portal/reports/export?kind=invoices&${qs}`}>Invoices CSV</a>
        <PrintButton />
      </PageHeader>

      <div className="no-print mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick date ranges">
          {presets.map((x) => {
            const on = x.from === from && x.to === to;
            return (
              <Link key={x.label} href={href({ from: x.from, to: x.to })} aria-current={on ? "true" : undefined} className={on ? "bk-btn bk-btn-sm" : "bk-btn-ghost bk-btn-sm"}>
                {x.label}
              </Link>
            );
          })}
        </div>
        <form className="flex flex-wrap items-end gap-2" action="/portal/reports">
          {tab !== "overview" ? <input type="hidden" name="tab" value={tab} /> : null}
          {all ? <input type="hidden" name="all" value="1" /> : null}
          <label className="min-w-0 flex-1 sm:flex-none">
            <span className="bk-label">From</span>
            <input type="date" name="from" defaultValue={from} max={today} className="bk-input sm:!w-auto" />
          </label>
          <label className="min-w-0 flex-1 sm:flex-none">
            <span className="bk-label">To</span>
            <input type="date" name="to" defaultValue={to} className="bk-input sm:!w-auto" />
          </label>
          <button className="bk-btn-ghost">Apply</button>
        </form>
      </div>

      {canAll ? (
        <div className="no-print mb-5 flex flex-wrap gap-2" role="group" aria-label="Outlets">
          <Link href={href({ all: false })} aria-current={all ? undefined : "true"} className={all ? "bk-btn-ghost bk-btn-sm" : "bk-btn bk-btn-sm"}>{ctx.outlet.name}</Link>
          <Link href={href({ all: true })} aria-current={all ? "true" : undefined} className={all ? "bk-btn bk-btn-sm" : "bk-btn-ghost bk-btn-sm"}>All outlets</Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Money received" value={rm(cur.revenue)} current={cur.revenue} previous={was.revenue} hint={`${rm(cur.online)} online, ${rm(cur.counter)} counter`} spark={series.map((d) => d.revenue)} />
        <Kpi label="Bookings kept" value={cur.bookings} current={cur.bookings} previous={was.bookings} hint={`${(cur.bookings / days).toFixed(1)} a day on average`} spark={series.map((d) => d.bookings)} color={1} />
        <Kpi label="Average booking" value={rm(cur.avgBookingValue)} current={cur.avgBookingValue} previous={was.avgBookingValue} hint={`${rm(cur.bookedValue)} booked in total`} spark={series.map((d) => (d.bookings ? d.revenue / d.bookings : 0))} color={3} />
        <Kpi label="Occupancy" value={`${occ.pct}%`} current={occ.pct} previous={occPrev.pct} hint="Of the time that could be booked" spark={occ.days.map((d) => d.pct)} color={2} />
        <Kpi label="Customers" value={cur.customers} current={cur.customers} previous={was.customers} hint="With a booking in this period" spark={series.map((d) => d.bookings)} color={1} />
        <Kpi label="Lost bookings" value={lost} current={lost} previous={was.cancelled + was.noShows} invert hint={`${cur.cancelled} cancelled, ${cur.noShows} no-show`} spark={[was.cancelled + was.noShows, lost]} color={4} />
      </div>
      <p className="bk-muted mt-2 text-xs">
        Changes compare with {fmtDate(cmp.previousFrom)} to {fmtDate(cmp.previousTo)}.
      </p>

      <nav aria-label="Report sections" className="no-print -mx-1 mb-5 mt-5 flex gap-1 overflow-x-auto border-b border-zinc-200 px-1 dark:border-zinc-800">
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <Link
              key={t.id}
              href={href({ tab: t.id })}
              aria-current={on ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                on ? "border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300" : "border-transparent text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <h2 className="mb-3 hidden text-lg font-bold text-zinc-950 print:block">{TABS.find((t) => t.id === tab)?.label}</h2>
      {body}
    </>
  );
}
