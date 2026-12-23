import { Empty, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { q } from "@/lib/db";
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
    `SELECT b.code, b.date, b.start_min, b.service_name, b.status, b.price_cents, b.paid_cents, o.name AS outlet_name, o.slug
     FROM bookings b JOIN customers c ON c.id = b.customer_id JOIN outlets o ON o.id = b.outlet_id
     WHERE c.user_id = $1 OR (c.email = $2 AND (SELECT email_verified_at FROM users WHERE id = $1) IS NOT NULL)
     ORDER BY b.date DESC, b.start_min DESC LIMIT 100`,
    [user.id, user.email]
  );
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
            <span className="flex items-center gap-3 text-sm"><span className="font-semibold">{rm(r.price_cents)}</span><StatusBadge status={r.status} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <PageHeader title="My bookings" sub={`Signed in as ${user.email}`}>
        <Link href="/explore" className="bk-btn">Book something</Link>
        <Link href="/account" className="bk-btn-ghost">My account</Link>
        <form action={logoutAction}><button className="bk-btn-ghost">Sign out</button></form>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <h2 className="bk-h2 mb-3">Upcoming</h2>
      {upcoming.length ? list(upcoming) : <Empty title="Nothing booked yet">Find a venue and pick a time.</Empty>}
      {past.length ? (<><h2 className="bk-h2 mb-3 mt-8">Past</h2>{list(past)}</>) : null}
    </main>
  );
}
