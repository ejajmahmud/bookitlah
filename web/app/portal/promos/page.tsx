import { Submit } from "@/components/client";
import { Badge, Card, Empty, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { promoLabel } from "@/lib/promo";
import { portalCtx } from "@/lib/session";
import { fmtDate, myNow, rm } from "@/lib/util";
import { savePromoAction, togglePromoAction } from "../promo-actions";

export const metadata = { title: "Promo codes" };

function statusOf(p: any, today: string): { label: string; tone: string } {
  if (!p.active) return { label: "Off", tone: "zinc" };
  if (p.max_uses != null && p.used >= p.max_uses) return { label: "Used up", tone: "amber" };
  if (p.ends_on && p.ends_on < today) return { label: "Ended", tone: "amber" };
  if (p.starts_on && p.starts_on > today) return { label: "Scheduled", tone: "blue" };
  return { label: "Active", tone: "green" };
}

function datesOf(p: any) {
  if (p.starts_on && p.ends_on) return `${fmtDate(p.starts_on)} to ${fmtDate(p.ends_on)}`;
  if (p.starts_on) return `From ${fmtDate(p.starts_on)}`;
  if (p.ends_on) return `Until ${fmtDate(p.ends_on)}`;
  return "Any date";
}

export default async function Promos({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const promos = await q<any>("SELECT * FROM promo_codes WHERE outlet_id = $1 ORDER BY active DESC, created_at DESC", [ctx.outlet.id]);
  const today = myNow().date;
  return (
    <>
      <PageHeader title="Promo codes" sub="Discount codes customers can enter when they book online. Counter bookings are not affected." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Codes">
          {promos.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Code</th><th>Discount</th><th>Uses</th><th>Booking dates</th><th>Minimum</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {promos.map((r) => {
                const s = statusOf(r, today);
                return (
                  <tr key={r.id}>
                    <td className="font-mono font-semibold">{r.code}</td>
                    <td>{promoLabel(r)}</td>
                    <td>{r.used} / {r.max_uses ?? "no limit"}</td>
                    <td>{datesOf(r)}</td>
                    <td>{r.min_cents > 0 ? rm(r.min_cents) : "None"}</td>
                    <td><Badge tone={s.tone}>{s.label}</Badge></td>
                    <td>
                      <form action={togglePromoAction} className="flex justify-end">
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                        <Submit className={r.active ? "bk-btn-danger" : "bk-btn-ghost"}>{r.active ? "Deactivate" : "Reactivate"}</Submit>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody></table></TableWrap>
          ) : <Empty title="No promo codes yet">Create a code and share it with your customers. The promo code box appears on your booking page once a code is active.</Empty>}
        </Card>
        <Card title="Create a code">
          <form action={savePromoAction} className="space-y-3">
            <Field label="Code" hint="3 to 20 letters and digits. Customers can type it in any case."><input name="code" required minLength={3} maxLength={20} pattern="[A-Za-z0-9]{3,20}" className="bk-input uppercase" placeholder="RAYA10" autoComplete="off" spellCheck={false} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Discount type"><select name="kind" className="bk-input" defaultValue="percent"><option value="percent">Percent (%)</option><option value="fixed">Fixed amount (RM)</option></select></Field>
              <Field label="Value" hint="1 to 100 for percent, or whole ringgit."><input name="value" type="number" required min={1} step={1} className="bk-input" defaultValue={10} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="First booking date" hint="Optional."><input name="starts_on" type="date" className="bk-input" /></Field>
              <Field label="Last booking date" hint="Optional."><input name="ends_on" type="date" className="bk-input" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Use limit" hint="Leave empty for no limit."><input name="max_uses" type="number" min={1} step={1} className="bk-input" /></Field>
              <Field label="Minimum booking price (RM)" hint="Leave empty for none."><input name="min" type="number" min={0} step="0.01" className="bk-input" /></Field>
            </div>
            <p className="bk-muted text-xs">The dates apply to the day of the booking, not the day the customer books.</p>
            <Submit>Create code</Submit>
          </form>
        </Card>
      </div>
    </>
  );
}
