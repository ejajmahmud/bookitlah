import { industryOf } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Empty, Notice, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { fmtDate, fmtTime, isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { bookingStatusAction } from "../ops-actions";

export const metadata = { title: "Bookings" };

export default async function Bookings({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const date = isDate(p.date) ? p.date : p.q ? "" : myNow().date;
  const where = ["b.outlet_id = $1"];
  const params: unknown[] = [ctx.outlet.id];
  if (date) { params.push(date); where.push(`b.date = $${params.length}`); }
  if (p.status) { params.push(p.status); where.push(`b.status = $${params.length}`); }
  if (p.q) { params.push(`%${p.q.toLowerCase()}%`); where.push(`(lower(b.code) LIKE $${params.length} OR lower(c.name) LIKE $${params.length} OR c.phone LIKE $${params.length})`); }
  const rows = await q<any>(
    `SELECT b.*, r.name AS resource_name, c.name AS customer_name, c.phone AS customer_phone
     FROM bookings b JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE ${where.join(" AND ")} ORDER BY b.date DESC, b.start_min LIMIT 200`,
    params
  );
  const here = `/portal/bookings?${new URLSearchParams({ ...(date ? { date } : {}), ...(p.status ? { status: p.status } : {}), ...(p.q ? { q: p.q } : {}) })}`;
  const act = (id: string, to: string, label: string, cls = "bk-btn-ghost bk-btn-sm", confirm?: string) => (
    <form action={bookingStatusAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} /><input type="hidden" name="back" value={here} /><Submit className={cls} confirm={confirm}>{label}</Submit></form>
  );
  return (
    <>
      <PageHeader title={industryOf(ctx.outlet).bookings} sub={date ? fmtDate(date) : "Search results"}><Link href={`/portal/bookings/new${date ? `?date=${date}` : ""}`} className="bk-btn">New booking</Link></PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card>
        <form className="mb-4 grid gap-2 sm:grid-cols-[auto_auto_1fr_auto]">
          <input type="date" name="date" defaultValue={date} aria-label="Date" className="bk-input" />
          <select name="status" defaultValue={p.status ?? ""} aria-label="Status" className="bk-input">
            <option value="">Any status</option>
            {["pending", "confirmed", "checked_in", "completed", "cancelled", "no_show", "expired"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
          </select>
          <input name="q" defaultValue={p.q} placeholder="Code, name or phone" aria-label="Search" className="bk-input" />
          <button className="bk-btn-ghost">Filter</button>
        </form>
        {rows.length ? (
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>When</th><th>Code</th><th>Customer</th><th>Service</th><th>Where</th><th>Total</th><th>Paid</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap font-semibold">{date ? "" : `${b.date} `}{fmtTime(b.start_min)}</td>
                    <td><a className="bk-link" href={`/booking/${b.code}`} target="_blank" rel="noopener noreferrer">{b.code}</a><div className="bk-muted text-xs">{b.event_id ? <Link className="bk-link" href={`/portal/events/${b.event_id}`}>group event</Link> : b.source === "counter_qr" ? "counter QR" : b.source}</div></td>
                    <td>{b.customer_name ?? "Guest"}<div className="bk-muted text-xs">{b.customer_phone ? `+${b.customer_phone}` : ""}</div></td>
                    <td>{b.service_name}{b.notes ? <div className="bk-muted text-xs">{b.notes}</div> : null}</td>
                    <td>{b.resource_name}</td><td>{rm(b.price_cents)}</td><td>{rm(b.paid_cents)}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {b.status === "confirmed" ? act(b.id, "checked_in", "Check in", "bk-btn bk-btn-sm") : null}
                        {["confirmed", "checked_in"].includes(b.status) && b.paid_cents < b.price_cents ? <Link className="bk-btn-ghost bk-btn-sm" href={b.event_id ? `/portal/events/${b.event_id}` : `/portal/pos?booking=${b.code}`}>Take payment</Link> : null}
                        {b.status === "checked_in" ? act(b.id, "completed", "Complete") : null}
                        {["pending", "confirmed"].includes(b.status) ? <Link className="bk-btn-ghost bk-btn-sm" href={`/portal/bookings/move?id=${b.id}`}>Move</Link> : null}
                        {b.status === "confirmed" ? act(b.id, "no_show", "No-show", "bk-btn-ghost bk-btn-sm", "Mark as a no-show? Any deposit is kept.") : null}
                        {["pending", "confirmed"].includes(b.status) ? act(b.id, "cancelled", "Cancel", "bk-btn-danger", "Cancel this booking? Any online deposit is returned to the customer.") : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : <Empty title="No bookings match">Try another date or clear the filters.</Empty>}
      </Card>
    </>
  );
}
