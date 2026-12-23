import { Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { hasFeature, staffLimit } from "@/lib/plans";
import { atLeast, portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { removeMemberAction, saveMemberAction } from "../manage-actions";

export const metadata = { title: "Staff" };

export default async function Staff({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const members = await q<any>("SELECT m.*, (u.password_hash IS NOT NULL) AS has_login FROM members m LEFT JOIN users u ON u.id = m.user_id WHERE m.business_id = $1 AND m.active ORDER BY (m.role = 'owner') DESC, m.name", [ctx.business.id]);
  const limit = staffLimit(ctx.business);
  const used = members.filter((m) => m.role !== "owner").length;
  const edit = p.edit ? members.find((m) => m.id === p.edit) : null;
  const owner = atLeast(ctx, "owner");
  const commissions = hasFeature(ctx.business, "staff_commissions");
  return (
    <>
      <PageHeader title="Staff" sub={limit == null ? `${used} staff accounts, no limit on your package` : `${used} of ${limit} staff accounts used`} />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Name</th><th>Role</th><th>Outlet</th>{commissions ? <><th>Commission</th><th>Base salary</th></> : null}<th>Login</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="font-semibold">{m.name}<div className="bk-muted text-xs font-normal">{m.email}</div></td>
                    <td className="capitalize">{m.role}</td>
                    <td>{ctx.outlets.find((o) => o.id === m.outlet_id)?.name ?? "All outlets"}</td>
                    {commissions ? <><td>{m.commission_pct}%</td><td>{rm(m.base_salary_cents)}</td></> : null}
                    <td>{m.has_login ? <Badge tone="green">Active</Badge> : m.email ? <Badge tone="amber">Invited</Badge> : <Badge>No login</Badge>}</td>
                    <td><div className="flex justify-end gap-2">
                      <Link className="bk-link text-xs" href={`/portal/staff?edit=${m.id}`}>Edit</Link>
                      {owner && m.role !== "owner" ? <form action={removeMemberAction}><input type="hidden" name="id" value={m.id} /><Submit className="bk-btn-danger" confirm={`Remove ${m.name}? They lose access straight away.`}>Remove</Submit></form> : null}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
        <Card title={edit ? `Edit ${edit.name}` : "Add a staff member"} sub={edit ? undefined : "With an email they get an invitation to set a password. Without one they appear in the POS only."}>
          <form action={saveMemberAction} className="space-y-3" key={edit?.id ?? "new"}>
            {edit ? <input type="hidden" name="id" value={edit.id} /> : null}
            <Field label="Name"><input name="name" required className="bk-input" defaultValue={edit?.name ?? ""} /></Field>
            {!edit || !edit.user_id ? <Field label="Email" hint={edit ? "Add an email to send this person a sign-in invitation." : undefined}><input name="email" type="email" className="bk-input" defaultValue={edit?.email ?? ""} /></Field> : null}
            <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" defaultValue={edit?.phone ?? ""} /></Field>
            <Field label="Role" hint="Staff: bookings, check-in and POS. Manager: also services, stock, reports and settings.">
              <select name="role" className="bk-input" defaultValue={edit?.role ?? "staff"} disabled={edit?.role === "owner"}>
                <option value="staff">Staff</option>{owner ? <option value="manager">Manager</option> : null}{edit?.role === "owner" ? <option value="owner">Owner</option> : null}
              </select>
            </Field>
            {ctx.outlets.length > 1 ? <Field label="Works at"><select name="outlet" className="bk-input" defaultValue={edit?.outlet_id ?? ""}><option value="">All outlets</option>{ctx.outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field> : null}
            {commissions && owner ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Commission %"><input name="commission" type="number" min={0} max={100} className="bk-input" defaultValue={edit?.commission_pct ?? 0} /></Field>
                <Field label="Base salary (RM)"><input name="salary" inputMode="decimal" className="bk-input" defaultValue={edit ? (edit.base_salary_cents / 100).toFixed(2) : ""} /></Field>
              </div>
            ) : commissions ? <p className="bk-muted text-xs">Only the owner sets commission and salary.</p> : <p className="bk-muted text-xs">Commission tracking is part of the Pro package.</p>}
            <div className="flex gap-2"><Submit>{edit ? "Save" : "Add staff member"}</Submit>{edit ? <Link href="/portal/staff" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
      </div>
    </>
  );
}
