import { Submit } from "@/components/client";
import { Card, Empty, Notice, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import { refundAction } from "../ops-actions";

export const metadata = { title: "Refunds" };

export default async function Refunds({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const rows = await q<any>(
    `SELECT p.*, b.code, b.date AS booking_date, b.status AS booking_status, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
     FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE p.outlet_id = ANY($1) AND p.status IN ('refund_due','refunded') ORDER BY (p.status = 'refund_due') DESC, p.created_at DESC LIMIT 100`,
    [ctx.outlets.map((o) => o.id)]
  );
  const due = rows.filter((r) => r.status === "refund_due");
  const owner = atLeast(ctx, "owner");
  return (
    <>
      <PageHeader title="Refunds" sub={due.length ? `${due.length} refund${due.length === 1 ? "" : "s"} waiting, ${rm(due.reduce((s, r) => s + r.amount_cents, 0))} in total` : "Nothing is waiting to be refunded."} />
      <Notice ok={p.ok} err={p.err} />
      <Card sub="When a paid booking is cancelled inside the free window, BookItLah sends the money back through your HitPay account. If that fails, it waits here.">
        {rows.length ? (
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Booking</th><th>Customer</th><th>Amount</th><th>Paid on</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.code ?? "No booking"}<div className="bk-muted text-xs font-normal">{r.booking_date} · {r.booking_status?.replace("_", " ")}</div></td>
                    <td>{r.customer_name ?? "Guest"}<div className="bk-muted text-xs">{r.customer_phone ? `+${r.customer_phone}` : r.customer_email}</div></td>
                    <td>{rm(r.amount_cents)}</td><td>{r.date}</td><td><StatusBadge status={r.status} /></td>
                    <td>{r.status === "refund_due" ? (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <form action={refundAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="retry" /><Submit className="bk-btn bk-btn-sm">Refund through HitPay</Submit></form>
                        {owner ? <form action={refundAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="manual" /><Submit className="bk-btn-ghost bk-btn-sm" confirm={`Confirm you have already returned ${rm(r.amount_cents)} to the customer yourself?`}>I refunded it myself</Submit></form> : null}
                      </div>
                    ) : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : <Empty title="No refunds yet" />}
      </Card>
    </>
  );
}
