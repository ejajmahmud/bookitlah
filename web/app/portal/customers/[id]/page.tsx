import { Submit } from "@/components/client";
import { Badge, Card, Empty, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import { fmtDate, fmtTime, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSeriesAction } from "../../recurring-actions";

export const metadata = { title: "Customer" };

const LIVE = ["pending", "confirmed", "checked_in"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function BookingTable({ rows }: { rows: any[] }) {
  return (
    <TableWrap>
      <table className="bk-table">
        <thead><tr><th>Code</th><th>Date</th><th>Time</th><th>Service</th><th>Court</th><th>Status</th><th>Price</th><th>Paid</th></tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td className="whitespace-nowrap font-semibold"><a className="bk-link" href={`/booking/${b.code}`} target="_blank" rel="noopener noreferrer">{b.code}</a></td>
              <td className="whitespace-nowrap">{fmtDate(b.date)}</td>
              <td className="whitespace-nowrap">{fmtTime(b.start_min)} to {fmtTime(b.end_min)}</td>
              <td>{b.service_name}{b.series_id ? <div className="bk-muted text-xs">Weekly series</div> : null}</td>
              <td>{b.resource_name}</td>
              <td><StatusBadge status={b.status} /></td>
              <td className="whitespace-nowrap">{rm(b.price_cents)}</td>
              <td className="whitespace-nowrap">{rm(b.paid_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export default async function CustomerDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  // The customer must belong to this business. Anything else is a 404, never another venue's data.
  const c = await q1<any>("SELECT * FROM customers WHERE id = $1 AND business_id = $2", [String(id ?? ""), ctx.business.id]);
  if (!c) notFound();

  const today = myNow().date;
  const outletIds = ctx.outlets.map((o) => o.id);
  const bookingSql = `SELECT b.*, r.name AS resource_name FROM bookings b JOIN resources r ON r.id = b.resource_id
     WHERE b.customer_id = $1 AND b.business_id = $2 AND b.outlet_id = ANY($3)`;
  const [stats, upcoming, past, orders, passes, seriesRows] = await Promise.all([
    q1<any>(
      `SELECT
         (SELECT COUNT(*)::int FROM bookings b WHERE b.customer_id = $1 AND b.business_id = $2 AND b.status IN ('confirmed','checked_in','completed')) AS visits,
         (SELECT COALESCE(SUM(b.paid_cents),0)::int FROM bookings b WHERE b.customer_id = $1 AND b.business_id = $2)
           + (SELECT COALESCE(SUM(o.total_cents),0)::int FROM orders o WHERE o.customer_id = $1 AND o.business_id = $2 AND o.booking_id IS NULL) AS spent,
         (SELECT COUNT(*)::int FROM bookings b WHERE b.customer_id = $1 AND b.business_id = $2 AND b.status = 'no_show') AS no_shows`,
      [c.id, ctx.business.id]
    ),
    q<any>(`${bookingSql} AND b.date >= $4 AND b.status = ANY($5) ORDER BY b.date, b.start_min LIMIT 100`, [c.id, ctx.business.id, outletIds, today, LIVE]),
    q<any>(`${bookingSql} AND NOT (b.date >= $4 AND b.status = ANY($5)) ORDER BY b.date DESC, b.start_min DESC LIMIT 100`, [c.id, ctx.business.id, outletIds, today, LIVE]),
    q<any>(
      `SELECT o.* FROM orders o WHERE o.customer_id = $1 AND o.business_id = $2 AND o.outlet_id = ANY($3)
       ORDER BY o.date DESC, o.created_at DESC LIMIT 100`,
      [c.id, ctx.business.id, outletIds]
    ),
    q<any>(
      `SELECT cp.id, cp.credits_left, cp.expires_at, p.name, p.credits FROM customer_passes cp
       JOIN passes p ON p.id = cp.pass_id JOIN outlets o ON o.id = p.outlet_id
       WHERE cp.customer_id = $1 AND o.business_id = $2 AND cp.credits_left > 0 AND cp.expires_at >= $3
       ORDER BY cp.expires_at`,
      [c.id, ctx.business.id, today]
    ),
    q<any>(`${bookingSql} AND b.series_id IS NOT NULL ORDER BY b.date, b.start_min LIMIT 500`, [c.id, ctx.business.id, outletIds]),
  ]);

  const seriesMap = new Map<string, any[]>();
  for (const b of seriesRows) {
    if (!seriesMap.has(b.series_id)) seriesMap.set(b.series_id, []);
    seriesMap.get(b.series_id)!.push(b);
  }
  const isLeft = (b: any) => b.date >= today && (b.status === "pending" || b.status === "confirmed");
  // Series with visits still to come first, then the most recent finished ones.
  const series = [...seriesMap.entries()]
    .map(([sid, rows]) => ({ id: sid, rows, left: rows.filter(isLeft) }))
    .sort((a, b) => Number(b.left.length > 0) - Number(a.left.length > 0) || (a.rows[0].date < b.rows[0].date ? 1 : -1));
  const canCancelSeries = atLeast(ctx, "manager");
  const lastVisit = c.last_visit_at ? new Date(c.last_visit_at).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }) : "Never";

  return (
    <>
      <PageHeader title={c.name} sub="Customer record">
        <Link href="/portal/customers" className="bk-btn-ghost">Back</Link>
        <Link href={`/portal/customers?edit=${c.id}`} className="bk-btn-ghost">Edit</Link>
        <Link href="/portal/bookings/new" className="bk-btn">New booking</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />

      <Card className="mb-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0"><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Mobile</dt><dd className="mt-1 break-words">{c.phone ? <a className="bk-link" href={`tel:+${c.phone}`}>+{c.phone}</a> : "Not given"}</dd></div>
          <div className="min-w-0"><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Email</dt><dd className="mt-1 break-all">{c.email ? <a className="bk-link" href={`mailto:${c.email}`}>{c.email}</a> : "Not given"}</dd></div>
          <div className="min-w-0"><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Offers</dt><dd className="mt-1">{c.marketing_ok ? <Badge tone="green">Agrees to receive offers</Badge> : <Badge>Does not want offers</Badge>}</dd></div>
          <div className="min-w-0"><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Notes</dt><dd className="mt-1 whitespace-pre-wrap break-words">{c.notes || "No notes"}</dd></div>
        </dl>
      </Card>

      <div className="mb-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat label="Visits" value={stats?.visits ?? 0} />
        <Stat label="Total spent" value={rm(stats?.spent ?? 0)} hint="Paid bookings and counter sales" />
        <Stat label="No-shows" value={stats?.no_shows ?? 0} />
        <Stat label="Last visit" value={lastVisit} />
      </div>

      <div className="space-y-5">
        <Card title="Upcoming bookings" sub={upcoming.length ? `${upcoming.length} to come` : undefined}>
          {upcoming.length ? <BookingTable rows={upcoming} /> : <Empty title="Nothing booked ahead">New bookings for this customer appear here.</Empty>}
        </Card>

        {series.length ? (
          <Card title="Weekly series" sub="Repeat bookings made together at the counter.">
            <div className="space-y-4">
              {series.map((s) => {
                const head = s.rows[0];
                return (
                  <div key={s.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100">{head.service_name}, every {WEEKDAYS[new Date(`${head.date}T00:00:00Z`).getUTCDay()]} at {fmtTime(head.start_min)}</div>
                        <div className="bk-muted mt-0.5 text-xs">{s.rows.length} {s.rows.length === 1 ? "booking" : "bookings"} from {fmtDate(head.date)}. {s.left.length} still to come.</div>
                      </div>
                      {s.left.length && canCancelSeries ? (
                        <form action={cancelSeriesAction}>
                          <input type="hidden" name="customer" value={c.id} />
                          <input type="hidden" name="series" value={s.id} />
                          <input type="hidden" name="from" value={today} />
                          <Submit className="bk-btn-danger bk-btn-sm" confirm={`Cancel the ${s.left.length} upcoming ${s.left.length === 1 ? "booking" : "bookings"} in this series? The slots become free again.`}>Cancel the rest of this series</Submit>
                        </form>
                      ) : null}
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2 text-xs">
                      {s.rows.map((b) => (
                        <li key={b.id} className="flex items-center gap-1.5 rounded-lg bg-zinc-50 px-2 py-1 dark:bg-zinc-900">
                          <a className="bk-link whitespace-nowrap" href={`/booking/${b.code}`} target="_blank" rel="noopener noreferrer">{fmtDate(b.date)}</a>
                          <StatusBadge status={b.status} />
                        </li>
                      ))}
                    </ul>
                    {s.left.length && !canCancelSeries ? <p className="bk-muted mt-3 text-xs">Ask a manager to cancel the rest of this series.</p> : null}
                  </div>
                );
              })}
            </div>
          </Card>
        ) : null}

        <Card title="Past bookings" sub={past.length === 100 ? "Latest 100" : undefined}>
          {past.length ? <BookingTable rows={past} /> : <Empty title="No past bookings" />}
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Counter purchases" sub={orders.length === 100 ? "Latest 100" : undefined}>
            {orders.length ? (
              <TableWrap>
                <table className="bk-table">
                  <thead><tr><th>Code</th><th>Date</th><th>Total</th><th>Method</th></tr></thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="whitespace-nowrap font-semibold">{o.code}</td>
                        <td className="whitespace-nowrap">{fmtDate(o.date)}</td>
                        <td className="whitespace-nowrap">{rm(o.total_cents)}{o.status !== "paid" ? <span className="ml-2"><StatusBadge status={o.status} /></span> : null}</td>
                        <td className="capitalize">{String(o.method ?? "").replace(/_/g, " ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : <Empty title="No counter purchases" />}
          </Card>
          <Card title="Active packages">
            {passes.length ? (
              <TableWrap>
                <table className="bk-table">
                  <thead><tr><th>Package</th><th>Credits left</th><th>Expires</th></tr></thead>
                  <tbody>
                    {passes.map((cp) => (
                      <tr key={cp.id}>
                        <td className="font-semibold">{cp.name}</td>
                        <td className="whitespace-nowrap">{cp.credits_left} of {cp.credits}</td>
                        <td className="whitespace-nowrap">{fmtDate(cp.expires_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : <Empty title="No active packages" />}
          </Card>
        </div>
      </div>
    </>
  );
}
