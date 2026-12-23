import { Submit } from "@/components/client";
import { Badge, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { listNotifications } from "@/lib/notifications";
import { portalCtx } from "@/lib/session";
import Link from "next/link";
import { markAllReadAction } from "../notification-actions";

export const metadata = { title: "Notifications" };

const KINDS: Record<string, { label: string; tone: string }> = {
  booking: { label: "Booking", tone: "blue" },
  cancel: { label: "Cancelled", tone: "red" },
  refund: { label: "Refund", tone: "amber" },
  stock: { label: "Stock", tone: "amber" },
};

function when(at: unknown) {
  const d = new Date(at as any);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60);
    return `${h} hour${h === 1 ? "" : "s"} ago`;
  }
  return d.toLocaleString("en-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" });
}

export default async function Notifications({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ allowSuspended: true });
  const rows = await listNotifications(ctx.business.id, ctx.outlets.map((o) => o.id), 100);
  const unread = rows.filter((r) => !r.read_at).length;
  const outletName = new Map<string, string>(ctx.outlets.map((o) => [o.id, o.name]));
  return (
    <>
      <PageHeader title="Notifications" sub={unread ? `${unread} unread. Showing the latest ${rows.length}.` : "New bookings, cancellations, refunds and low stock show up here."}>
        {unread ? <form action={markAllReadAction}><Submit className="bk-btn-ghost">Mark all as read</Submit></form> : null}
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      {rows.length ? (
        <Card>
          <ul className="-my-2 divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((n) => {
              const kind = KINDS[n.kind];
              const isUnread = !n.read_at;
              const href = typeof n.href === "string" && n.href.startsWith("/") && !n.href.startsWith("//") ? n.href : "";
              return (
                <li key={n.id} className={`-mx-2 flex gap-3 rounded-lg px-2 py-3 ${isUnread ? "bg-blue-50/70 dark:bg-blue-950/40" : ""}`}>
                  <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${isUnread ? "bg-blue-600" : "bg-transparent"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {kind ? <Badge tone={kind.tone}>{kind.label}</Badge> : null}
                      {isUnread ? <span className="sr-only">Unread.</span> : null}
                      <p className={`min-w-0 break-words text-sm text-zinc-950 dark:text-white ${isUnread ? "font-bold" : "font-medium"}`}>{n.title}</p>
                    </div>
                    {n.body ? <p className="bk-muted mt-1 break-words text-sm">{n.body}</p> : null}
                    <p className="bk-muted mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                      <span>{when(n.created_at)}</span>
                      {n.outlet_id && ctx.outlets.length > 1 && outletName.get(n.outlet_id) ? <span>{outletName.get(n.outlet_id)}</span> : null}
                      {href ? <Link href={href} className="no-print font-semibold text-blue-700 bk-pill dark:text-blue-400">Open</Link> : null}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : (
        <Empty title="No notifications yet">You will see a note here when a customer books or cancels online, a refund is waiting, or a product runs low.</Empty>
      )}
    </>
  );
}
