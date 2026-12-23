import { PrintButton } from "@/components/client";
import { Bars, Card, PageHeader, Stat } from "@/components/ui";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { busyHours, revenueSeries, topServices } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { addDays, fmtTime, isDate, myNow, rm } from "@/lib/util";

export const metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const today = myNow().date;
  const from = isDate(p.from) ? p.from : addDays(today, -29);
  const to = isDate(p.to) && p.to >= from ? p.to : today;
  const ids = [ctx.outlet.id];
  const [series, services, hours, mix, counts] = await Promise.all([
    revenueSeries(ids, from, to),
    topServices(ids, from, to),
    busyHours(ids, from, to),
    q1<any>(
      `SELECT COALESCE(SUM(amount_cents) FILTER (WHERE online),0)::int AS online, COALESCE(SUM(amount_cents) FILTER (WHERE NOT online),0)::int AS counter,
              COALESCE(SUM(amount_cents) FILTER (WHERE method = 'cash'),0)::int AS cash
       FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status = 'paid' AND purpose <> 'subscription'`,
      [ids, from, to]
    ),
    q1<any>(
      `SELECT COUNT(*) FILTER (WHERE status IN ('confirmed','checked_in','completed'))::int AS kept, COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              COUNT(*) FILTER (WHERE status = 'no_show')::int AS no_show, COUNT(*) FILTER (WHERE source = 'online')::int AS online, COUNT(*) FILTER (WHERE source = 'whatsapp')::int AS whatsapp,
              COUNT(*) FILTER (WHERE source = 'counter')::int AS counter
       FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3`,
      [ids, from, to]
    ),
  ]);
  const revenue = series.reduce((s, d) => s + d.revenue, 0);
  const days = series.length > 31 ? series.filter((_, i) => i % Math.ceil(series.length / 31) === 0) : series;
  const qs = `from=${from}&to=${to}`;
  return (
    <>
      <PageHeader title="Reports" sub={`${ctx.outlet.name}, ${from} to ${to}`}>
        <form className="flex flex-wrap gap-2">
          <input type="date" name="from" defaultValue={from} aria-label="From" className="bk-input !w-auto" />
          <input type="date" name="to" defaultValue={to} aria-label="To" className="bk-input !w-auto" />
          <button className="bk-btn-ghost">Apply</button>
        </form>
        <a className="bk-btn" href={`/portal/reports/export?kind=sales&${qs}`}>Sales CSV</a>
        <a className="bk-btn-ghost" href={`/portal/reports/export?kind=bookings&${qs}`}>Bookings CSV</a>
        <a className="bk-btn-ghost" href={`/portal/reports/export?kind=invoices&${qs}`}>Invoices CSV</a>
        <PrintButton />
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Money received" value={rm(revenue)} hint={`${rm(mix?.online ?? 0)} online, ${rm(mix?.counter ?? 0)} counter`} />
        <Stat label="Cash taken" value={rm(mix?.cash ?? 0)} hint="For reconciling the till" />
        <Stat label="Bookings kept" value={counts?.kept ?? 0} hint={`${counts?.online ?? 0} online, ${counts?.whatsapp ?? 0} WhatsApp, ${counts?.counter ?? 0} counter`} />
        <Stat label="Lost bookings" value={(counts?.cancelled ?? 0) + (counts?.no_show ?? 0)} hint={`${counts?.cancelled ?? 0} cancelled, ${counts?.no_show ?? 0} no-show`} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Money received by day"><Bars rows={days.map((d) => ({ label: d.date.slice(5), value: d.revenue }))} format={rm} /></Card>
        <div className="space-y-5">
          <Card title="Most booked services">{services.length ? <Bars rows={services.map((s) => ({ label: s.name, value: s.bookings }))} /> : <p className="bk-muted text-sm">No bookings in this period.</p>}</Card>
          <Card title="Busiest hours">{hours.length ? <Bars rows={hours.map((h) => ({ label: fmtTime(h.hour * 60), value: h.bookings }))} /> : <p className="bk-muted text-sm">No bookings in this period.</p>}</Card>
        </div>
      </div>
    </>
  );
}
