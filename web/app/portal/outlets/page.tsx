import { Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { INDUSTRIES, industryId } from "@/lib/industries";
import { hasFeature, outletLimit } from "@/lib/plans";
import { daySummary, revenueSeries } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { addDays, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { addOutletAction } from "../biz-actions";

export const metadata = { title: "Outlets" };

export default async function Outlets({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner" });
  const today = myNow().date;
  const limit = outletLimit(ctx.business);
  const multi = hasFeature(ctx.business, "multi_outlet");
  const stats = await Promise.all(
    ctx.outlets.map(async (o) => {
      const [day, month] = await Promise.all([daySummary([o], today), revenueSeries([o.id], addDays(today, -29), today)]);
      return { o, day, revenue30: month.reduce((s, d) => s + d.revenue, 0), bookings30: month.reduce((s, d) => s + d.bookings, 0) };
    })
  );
  return (
    <>
      <PageHeader title="Outlets" sub={`${ctx.outlets.length} of ${limit} outlet${limit === 1 ? "" : "s"} on your package`}>
        {multi ? <a className="bk-btn-ghost" href={`/portal/reports/export?kind=sales&all=1&from=${addDays(today, -29)}&to=${today}`}>All outlets, sales CSV</a> : null}
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card title={multi ? "All branches together" : "Your outlet"}>
        <TableWrap>
          <table className="bk-table">
            <thead><tr><th>Outlet</th><th>Status</th><th>Bookings today</th><th>Received today</th><th>Filled today</th><th>Bookings, 30 days</th><th>Received, 30 days</th></tr></thead>
            <tbody>
              {stats.map(({ o, day, revenue30, bookings30 }) => (
                <tr key={o.id}><td className="font-semibold">{o.name}<div className="bk-muted text-xs font-normal">{o.area}</div></td><td>{o.published ? <Badge tone="green">Published</Badge> : <Badge>Hidden</Badge>}</td><td>{day.bookings}</td><td>{rm(day.revenue)}</td><td>{day.occupancy}%</td><td>{bookings30}</td><td>{rm(revenue30)}</td></tr>
              ))}
            </tbody>
            {stats.length > 1 ? <tfoot><tr><td colSpan={2} className="font-bold">Total</td><td className="font-bold">{stats.reduce((s, x) => s + x.day.bookings, 0)}</td><td className="font-bold">{rm(stats.reduce((s, x) => s + x.day.revenue, 0))}</td><td /><td className="font-bold">{stats.reduce((s, x) => s + x.bookings30, 0)}</td><td className="font-bold">{rm(stats.reduce((s, x) => s + x.revenue30, 0))}</td></tr></tfoot> : null}
          </table>
        </TableWrap>
      </Card>
      <Card title="Add an outlet" className="mt-5 max-w-3xl" sub={ctx.outlets.length >= limit ? undefined : "Each outlet has its own booking page, services, stock and staff."}>
        {ctx.outlets.length >= limit ? (
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{ctx.business.plan === "multi" ? "Your quote covers the outlets you have now. Email hello@bookitlah.my or call 012-510 9716 to add more." : <>Starter and Pro cover one outlet. <Link className="bk-link" href="/portal/billing">Move to Multi-branch</Link> to add a second one and see every branch together.</>}</p>
        ) : (
          <form action={addOutletAction} className="grid gap-3 sm:grid-cols-2">
            <Field label="Outlet name"><input name="name" required className="bk-input" /></Field>
            <Field label="Industry"><select name="industry" className="bk-input" defaultValue={industryId(ctx.outlet)}>{Object.entries(INDUSTRIES).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}</select></Field>
            <Field label="Area"><input name="area" className="bk-input" /></Field>
            <Field label="How many can be booked at once"><input name="units" type="number" min={1} max={20} defaultValue={2} className="bk-input" /></Field>
            <Field label="Address" className="sm:col-span-2"><input name="address" className="bk-input" /></Field>
            <Field label="Phone"><input name="phone" type="tel" className="bk-input" /></Field>
            <div className="flex items-end"><Submit>Create outlet</Submit></div>
          </form>
        )}
      </Card>
    </>
  );
}
