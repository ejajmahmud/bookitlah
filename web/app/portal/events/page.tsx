import { Badge, Card, Empty, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { kindLabel, listEvents, MONEY_LABEL, MONEY_TONE } from "@/lib/groupevents";
import { portalCtx } from "@/lib/session";
import { fmtDate, myNow, rm } from "@/lib/util";
import Link from "next/link";

export const metadata = { title: "Events and groups" };

export default async function Events({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const events = await listEvents(ctx.business.id, [ctx.outlet.id]);
  const today = myNow().date;
  const live = events.filter((e) => e.status !== "cancelled");
  const upcoming = live.filter((e) => (e.first_date ?? "") >= today);
  const owed = live.reduce((s, e) => s + e.money.balanceCents, 0);
  const depositsDue = live.reduce((s, e) => s + e.money.depositDueCents, 0);
  return (
    <>
      <PageHeader title="Events and groups" sub={`${ctx.outlet.name}. Corporate events, parties and group bookings, each with its sessions, deposit and one invoice.`}>
        <Link href="/portal/events/new" className="bk-btn">New event</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Upcoming events" value={upcoming.length} />
        <Stat label="People expected" value={upcoming.reduce((s, e) => s + e.pax, 0)} />
        <Stat label="Deposits to collect" value={rm(depositsDue)} />
        <Stat label="Still owed in total" value={rm(owed)} />
      </div>
      <Card>
        {events.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>Event</th><th>Contact</th><th>First date</th><th>Sessions</th><th>People</th><th>Total</th><th>Paid</th><th>Status</th></tr></thead><tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td><Link className="bk-link font-semibold" href={`/portal/events/${e.id}`}>{e.title}</Link><div className="bk-muted text-xs">{e.code} · {kindLabel(e.kind)}</div></td>
                <td>{e.customer_name}{e.company ? <div className="bk-muted text-xs">{e.company}</div> : null}</td>
                <td className="whitespace-nowrap">{e.first_date ? fmtDate(e.first_date) : ""}</td>
                <td>{e.session_count}</td>
                <td>{e.pax}</td>
                <td className="whitespace-nowrap font-semibold">{rm(e.money.totalCents)}</td>
                <td className="whitespace-nowrap">{rm(e.money.paidCents)}</td>
                <td><Badge tone={MONEY_TONE[e.money.state]}>{MONEY_LABEL[e.money.state]}</Badge></td>
              </tr>
            ))}
          </tbody></table></TableWrap>
        ) : (
          <Empty title="No events yet">Book a corporate outing, a birthday party or any group in one go: several sessions, a deposit and one invoice. <Link className="bk-link" href="/portal/events/new">Create the first event</Link>.</Empty>
        )}
      </Card>
    </>
  );
}
