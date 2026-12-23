import { PrintButton } from "@/components/client";
import { Badge, Card, PageHeader, Stat, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { commissionTerms } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { myNow, rm } from "@/lib/util";
import Link from "next/link";

export const metadata = { title: "Commission statement" };

/** HitPay's published Malaysian rates. BookItLah does not see the real charge, so this is an estimate. */
function estFee(method: string, cents: number) {
  const m = method.toLowerCase();
  if (m.includes("fpx")) return 250;
  if (m.includes("card") || m.includes("visa") || m.includes("master")) return Math.round(cents * 0.012) + 100;
  return Math.round(cents * 0.012);
}

export default async function CommissionStatement({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const month = /^\d{4}-\d{2}$/.test(p.month ?? "") ? p.month : myNow().month;
  const terms = commissionTerms(ctx.business);
  const [rows, credits] = await Promise.all([
    q<any>(
      `SELECT p.id, p.date, p.amount_cents, p.method, p.status, bk.code, bk.service_name, o.name AS outlet, COALESCE(c.fee_cents, 0)::int AS fee
       FROM payments p JOIN outlets o ON o.id = p.outlet_id
       LEFT JOIN bookings bk ON bk.id = p.booking_id LEFT JOIN commissions c ON c.payment_id = p.id
       WHERE p.business_id = $1 AND p.online AND p.purpose = 'booking' AND p.status IN ('paid','refund_due','refunded') AND p.date LIKE $2
       ORDER BY p.date, p.created_at`,
      [ctx.business.id, `${month}-%`]
    ),
    q<any>("SELECT COALESCE(SUM(cents),0)::int AS s FROM commission_credits WHERE business_id = $1 AND to_char(created_at AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM') = $2", [ctx.business.id, month]),
  ]);
  const kept = rows.filter((r) => r.status === "paid");
  const paid = kept.reduce((s, r) => s + r.amount_cents, 0);
  const commission = kept.reduce((s, r) => s + r.fee, 0);
  const fees = kept.reduce((s, r) => s + estFee(r.method, r.amount_cents), 0);
  const credit = credits[0]?.s ?? 0;
  return (
    <>
      <PageHeader title="Commission statement" sub={`${ctx.business.name}, ${month}`}>
        <form className="flex gap-2"><input type="month" name="month" defaultValue={month} aria-label="Month" className="bk-input !w-auto" /><button className="bk-btn-ghost">Show</button></form>
        <PrintButton />
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Paid online by customers" value={rm(paid)} hint={`${kept.length} booking${kept.length === 1 ? "" : "s"}`} />
        <Stat label="BookItLah commission" value={rm(commission)} hint={terms.capCents == null ? `${terms.pct}%, no cap` : `${terms.pct}%, capped at ${rm(terms.capCents)} per outlet a month`} />
        <Stat label="HitPay charges, estimate" value={rm(fees)} hint="From HitPay's published rates" />
        <Stat label="Your share, estimate" value={rm(paid - commission - fees)} hint="After commission and HitPay charges" />
      </div>
      <Card title="Each online payment" className="mt-5">
        {rows.length ? (
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Date</th><th>Booking</th><th>Outlet</th><th>Method</th><th>Customer paid</th><th>Commission</th><th>HitPay, estimate</th><th>You receive, estimate</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const live = r.status === "paid";
                  const fee = live ? estFee(r.method, r.amount_cents) : 0;
                  return (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{r.date}</td>
                      <td>{r.code ? <Link className="bk-link" href={`/portal/bookings?q=${r.code}`}>{r.code}</Link> : "-"}<div className="bk-muted text-xs">{r.service_name}</div></td>
                      <td>{r.outlet}</td>
                      <td>{r.method || "Not recorded"}</td>
                      <td>{rm(r.amount_cents)}{live ? null : <> <Badge tone="amber">{r.status === "refunded" ? "Refunded" : "Refund due"}</Badge></>}</td>
                      <td>{live ? rm(r.fee) : rm(0)}</td>
                      <td>{rm(fee)}</td>
                      <td className="font-bold">{live ? rm(r.amount_cents - r.fee - fee) : rm(0)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr><td colSpan={4} className="text-right font-bold">Total kept</td><td className="font-bold">{rm(paid)}</td><td className="font-bold">{rm(commission)}</td><td className="font-bold">{rm(fees)}</td><td className="font-extrabold">{rm(paid - commission - fees)}</td></tr></tfoot>
            </table>
          </TableWrap>
        ) : <p className="bk-muted text-sm">No customer paid online in {month}.</p>}
        {credit > 0 ? <p className="mt-3 text-sm">Commission credited back for refunds this month: <strong>{rm(credit)}</strong>. It comes off your next commission invoice.</p> : null}
        <p className="bk-muted mt-3 text-xs">The money goes into your own HitPay account, and BookItLah invoices the commission at the start of the following month. HitPay charges are estimated from its published rates (DuitNow QR 1.2%, FPX RM2.50, cards 1.2% plus RM1); your HitPay dashboard has the exact figures. Walk-ins, cash and counter sales carry no commission.</p>
      </Card>
    </>
  );
}
