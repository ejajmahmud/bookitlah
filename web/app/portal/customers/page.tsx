import { industryOf } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Empty, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { saveCustomerAction } from "../manage-actions";

export const metadata = { title: "Customers" };

export default async function Customers({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const params: unknown[] = [ctx.business.id];
  let where = "c.business_id = $1";
  if (p.q) { params.push(`%${p.q.toLowerCase()}%`); where += " AND (lower(c.name) LIKE $2 OR c.phone LIKE $2 OR lower(c.email) LIKE $2)"; }
  const rows = await q<any>(
    `SELECT c.*, (SELECT COUNT(*)::int FROM bookings b WHERE b.customer_id = c.id AND b.status IN ('confirmed','checked_in','completed')) AS visits,
            (SELECT COALESCE(SUM(paid_cents),0)::int FROM bookings b WHERE b.customer_id = c.id) + (SELECT COALESCE(SUM(total_cents),0)::int FROM orders o WHERE o.customer_id = c.id AND o.booking_id IS NULL) AS spent,
            (SELECT COALESCE(SUM(credits_left),0)::int FROM customer_passes cp WHERE cp.customer_id = c.id AND cp.expires_at >= to_char(now() AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD')) AS credits
     FROM customers c WHERE ${where} ORDER BY c.last_visit_at DESC NULLS LAST, c.created_at DESC LIMIT 200`,
    params
  );
  const edit = p.edit ? rows.find((r) => r.id === p.edit) : null;
  return (
    <>
      <PageHeader title={industryOf(ctx.outlet).customers} sub={`${rows.length} shown`}><a className="bk-btn-ghost" href="/portal/reports/export?kind=customers">Export all as CSV</a></PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <form className="mb-4 flex gap-2"><input name="q" defaultValue={p.q} placeholder="Name, phone or email" aria-label="Search customers" className="bk-input" /><button className="bk-btn-ghost">Search</button></form>
          {rows.length ? (
            <TableWrap>
              <table className="bk-table">
                <thead><tr><th>Name</th><th>Contact</th><th>Visits</th><th>Spent</th><th>Credits</th><th>Last visit</th><th><span className="sr-only">Edit</span></th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold"><Link className="bk-link" href={`/portal/customers/${c.id}`}>{c.name}</Link>{c.notes ? <div className="bk-muted text-xs font-normal">{c.notes}</div> : null}</td>
                      <td>{c.phone ? `+${c.phone}` : ""}<div className="bk-muted text-xs">{c.email}</div></td>
                      <td>{c.visits}</td><td>{rm(c.spent)}</td><td>{c.credits || ""}</td>
                      <td>{c.last_visit_at ? new Date(c.last_visit_at).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur" }) : "Never"}</td>
                      <td><Link className="bk-link" href={`/portal/customers?edit=${c.id}`}>Edit</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : <Empty title="No customers yet">They appear here after their first booking or counter sale.</Empty>}
        </Card>
        <Card title={edit ? "Edit customer" : "Add a customer"}>
          <form action={saveCustomerAction} className="space-y-3" key={edit?.id ?? "new"}>
            {edit ? <input type="hidden" name="id" value={edit.id} /> : null}
            <Field label="Name"><input name="name" required className="bk-input" defaultValue={edit?.name ?? ""} /></Field>
            <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" defaultValue={edit?.phone ? `+${edit.phone}` : ""} /></Field>
            <Field label="Email"><input name="email" type="email" className="bk-input" defaultValue={edit?.email ?? ""} /></Field>
            <Field label="Notes" hint="Preferences, allergies, usual order."><textarea name="notes" rows={3} className="bk-input" defaultValue={edit?.notes ?? ""} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="marketing_ok" defaultChecked={edit ? edit.marketing_ok : true} /> Agrees to receive offers</label>
            <div className="flex gap-2"><Submit>Save</Submit>{edit ? <Link href="/portal/customers" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
      </div>
    </>
  );
}
