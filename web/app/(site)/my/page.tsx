import { Empty, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { requireUser } from "@/lib/session";
import { fmtDate, fmtTime, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { logoutAction } from "../../auth/actions";

export const metadata = { title: "My bookings" };
export const dynamic = "force-dynamic";

export default async function MyBookings({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await requireUser("/my");
  // Bookings made while signed in, plus earlier ones made with the same confirmed email.
  const rows = await q<any>(
    `SELECT b.id, b.code, b.date, b.start_min, b.service_name, b.status, b.price_cents, b.paid_cents, o.name AS outlet_name, o.slug
     FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN outlets o ON o.id = b.outlet_id
     WHERE c.user_id = $1 OR (c.email = $2 AND (SELECT email_verified_at FROM users WHERE id = $1) IS NOT NULL)
     ORDER BY b.date DESC, b.start_min DESC LIMIT 100`,
    [user.id, user.email]
  );
  const ids = rows.map((r) => r.id);
  // Every payment against those bookings: deposits paid online and anything taken at the counter.
  const payments = ids.length
    ? await q<any>(
        `SELECT p.id, p.amount_cents, p.method, p.online, p.status, p.date, b.code, b.service_name, o.name AS outlet_name,
                (SELECT i.id FROM invoices i WHERE i.booking_id = b.id ORDER BY i.created_at DESC LIMIT 1) AS invoice_id
         FROM payments p JOIN bookings b ON b.id = p.booking_id JOIN outlets o ON o.id = b.outlet_id
         WHERE p.booking_id = ANY($1) AND p.status IN ('paid','refund_due','refunding','refunded')
         ORDER BY p.created_at DESC LIMIT 100`,
        [ids]
      )
    : [];
  const member = await q1("SELECT 1 AS x FROM members WHERE user_id = $1 AND active LIMIT 1", [user.id]);
  const PAY_LABEL: Record<string, string> = { paid: "Paid", refund_due: "Refund on its way", refunding: "Refund on its way", refunded: "Refunded" };
  const today = myNow().date;
  const upcoming = rows.filter((r) => r.date >= today && ["pending", "confirmed", "checked_in"].includes(r.status)).reverse();
  const past = rows.filter((r) => !upcoming.includes(r));
  const list = (items: any[]) => (
    <ul className="space-y-2">
      {items.map((r) => (
        <li key={r.code}>
          <Link href={`/booking/${r.code}`} className="bk-card flex flex-wrap items-center justify-between gap-3 !p-4 hover:border-blue-600">
            <span>
              <span className="block font-bold text-zinc-950 dark:text-white">{r.outlet_name}</span>
              <span className="bk-muted text-sm">{r.service_name} · {fmtDate(r.date)} at {fmtTime(r.start_min)}</span>
            </span>
            <span className="flex items-center gap-3 text-sm"><span className="text-right"><span className="block font-semibold">{rm(r.price_cents)}</span><span className="bk-muted block text-xs">{r.paid_cents >= r.price_cents && r.price_cents > 0 ? "Paid in full" : r.paid_cents > 0 ? `${rm(r.paid_cents)} paid, ${rm(r.price_cents - r.paid_cents)} at the counter` : r.status === "cancelled" ? "Nothing paid" : "Pay at the counter"}</span></span><StatusBadge status={r.status} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <PageHeader title="My bookings" sub={`Signed in as ${user.email}`}>
        {member ? <Link href="/portal" className="bk-btn-ghost">Business portal</Link> : null}
        <Link href="/explore" className="bk-btn">Book something</Link>
        <Link href="/account" className="bk-btn-ghost">My account</Link>
        <form action={logoutAction}><button className="bk-btn-ghost">Sign out</button></form>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <h2 className="bk-h2 mb-3">Upcoming</h2>
      {upcoming.length ? list(upcoming) : <Empty title="Nothing booked yet">Find a venue and pick a time.</Empty>}
      {past.length ? (<><h2 className="bk-h2 mb-3 mt-8">Past</h2>{list(past)}</>) : null}
      <h2 id="payments" className="bk-h2 mb-3 mt-8 scroll-mt-24">Payments</h2>
      {payments.length ? (
        <div className="bk-card !p-0">
          <div className="overflow-x-auto">
            <table className="bk-table">
              <thead><tr><th>Date</th><th>Booking</th><th>How</th><th>Amount</th><th>Status</th><th><span className="sr-only">Invoice</span></th></tr></thead>
              <tbody>
                {payments.map((x) => (
                  <tr key={x.id}>
                    <td className="whitespace-nowrap">{fmtDate(x.date)}</td>
                    <td><Link className="bk-link" href={`/booking/${x.code}`}>{x.code}</Link><div className="bk-muted text-xs">{x.outlet_name} · {x.service_name}</div></td>
                    <td className="whitespace-nowrap">{x.online ? "Online" : "At the counter"}{x.method ? <span className="bk-muted"> · {String(x.method).replace(/_/g, " ")}</span> : null}</td>
                    <td className="whitespace-nowrap font-semibold">{rm(x.amount_cents)}</td>
                    <td className="whitespace-nowrap">{PAY_LABEL[x.status] ?? x.status}</td>
                    <td className="text-right">{x.invoice_id ? <Link className="bk-link text-xs" href={`/invoice/${x.invoice_id}`}>Invoice</Link> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="bk-muted text-sm">No payments yet. A deposit paid online or money taken at the counter for your booking shows here, with its invoice.</p>
      )}
    </main>
  );
}
