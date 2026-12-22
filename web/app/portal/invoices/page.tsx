import { Submit } from "@/components/client";
import { Card, Empty, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import { resendInvoiceAction } from "../manage-actions";

export const metadata = { title: "Invoices" };

export default async function Invoices({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const params: unknown[] = [ctx.outlet.id];
  let where = "outlet_id = $1";
  if (p.q) { params.push(`%${p.q.toLowerCase()}%`); where += " AND (lower(number) LIKE $2 OR lower(bill_to) LIKE $2 OR lower(email) LIKE $2)"; }
  const rows = await q<any>(`SELECT * FROM invoices WHERE ${where} ORDER BY created_at DESC LIMIT 200`, params);
  return (
    <>
      <PageHeader title="Invoices" sub="Issued automatically for every paid booking and counter sale." />
      <Notice ok={p.ok} err={p.err} />
      <Card>
        <form className="mb-4 flex gap-2"><input name="q" defaultValue={p.q} placeholder="Invoice number, name or email" aria-label="Search invoices" className="bk-input" /><button className="bk-btn-ghost">Search</button></form>
        {rows.length ? (
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Number</th><th>Date</th><th>Billed to</th><th>Total</th><th>Paid</th><th>Emailed</th><th>Send to</th></tr></thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id}>
                    <td><a className="bk-link" href={`/invoice/${i.id}`} target="_blank" rel="noopener noreferrer">{i.number}</a></td>
                    <td>{i.date}</td><td>{i.bill_to || "Walk-in"}</td><td>{rm(i.total_cents)}</td><td>{rm(i.paid_cents)}</td>
                    <td>{i.emailed_at ? "Yes" : "No"}</td>
                    <td><form action={resendInvoiceAction} className="flex gap-1.5"><input type="hidden" name="id" value={i.id} /><input name="email" type="email" defaultValue={i.email} placeholder="Email" aria-label={`Email for ${i.number}`} className="bk-input !w-48 !py-1 text-xs" /><Submit className="bk-btn-ghost bk-btn-sm">Send</Submit></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : <Empty title="No invoices yet">They appear after the first paid booking or counter sale.</Empty>}
      </Card>
    </>
  );
}
