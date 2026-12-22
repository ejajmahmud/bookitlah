import { PrintButton, Submit } from "@/components/client";
import { Badge, Card, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { staffEarnings } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { myNow, rm } from "@/lib/util";
import { closePayrollAction } from "../manage-actions";

export const metadata = { title: "Commissions" };

export default async function Commissions({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner", feature: "staff_commissions" });
  const month = /^\d{4}-\d{2}$/.test(p.month ?? "") ? p.month : myNow().month;
  const closed = await q1<any>("SELECT * FROM payroll_runs WHERE business_id = $1 AND month = $2", [ctx.business.id, month]);
  const lines: any[] = closed ? closed.lines : await staffEarnings(ctx.business.id, month);
  const total = lines.reduce((s, l) => s + l.total_cents, 0);
  return (
    <>
      <PageHeader title="Commissions and payroll" sub="Counter sales are credited to the staff member chosen in the POS.">
        <form className="flex gap-2"><input type="month" name="month" defaultValue={month} aria-label="Month" className="bk-input !w-auto" /><button className="bk-btn-ghost">Show</button></form>
        <PrintButton />
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card title={`Payroll for ${month}`} actions={closed ? <Badge tone="green">Closed</Badge> : <Badge tone="amber">Open, figures still moving</Badge>}>
        <TableWrap>
          <table className="bk-table">
            <thead><tr><th>Staff member</th><th>Sales credited</th><th>Orders</th><th>Rate</th><th>Commission</th><th>Base salary</th><th>To pay</th></tr></thead>
            <tbody>
              {lines.map((l) => <tr key={l.id}><td className="font-semibold">{l.name}<div className="bk-muted text-xs font-normal capitalize">{l.role}</div></td><td>{rm(l.sales_cents)}</td><td>{l.orders}</td><td>{l.commission_pct}%</td><td>{rm(l.commission_cents)}</td><td>{rm(l.base_salary_cents)}</td><td className="font-bold">{rm(l.total_cents)}</td></tr>)}
            </tbody>
            <tfoot><tr><td colSpan={6} className="text-right font-bold">Total</td><td className="font-extrabold">{rm(total)}</td></tr></tfoot>
          </table>
        </TableWrap>
        {!closed && month < myNow().month ? <form action={closePayrollAction} className="no-print mt-4"><input type="hidden" name="month" value={month} /><Submit confirm={`Close payroll for ${month}? The figures are saved as they are now.`}>Close payroll for {month}</Submit></form> : null}
        <p className="bk-muted mt-3 text-xs">BookItLah adds up what each person earned. Statutory contributions (EPF, SOCSO, EIS, PCB) are not calculated here.</p>
      </Card>
    </>
  );
}
