import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { fmtTime } from "@/lib/util";
import { saveRuleAction } from "../biz-actions";
import { archiveAction } from "../manage-actions";

export const metadata = { title: "Peak pricing" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Pricing({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager", feature: "peak_pricing" });
  const rules = await q<any>("SELECT * FROM price_rules WHERE outlet_id = $1 ORDER BY start_min", [ctx.outlet.id]);
  return (
    <>
      <PageHeader title="Peak and off-peak pricing" sub="Set different rates for busy and quiet hours. The first matching rule applies to a booking's start time." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Rules">
          {rules.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Name</th><th>Days</th><th>Hours</th><th>Change</th><th><span className="sr-only">Remove</span></th></tr></thead><tbody>
              {rules.map((r) => (
                <tr key={r.id}><td className="font-semibold">{r.name}</td><td>{(r.days as number[]).sort().map((d) => DAYS[d]).join(", ")}</td><td>{fmtTime(r.start_min)} to {fmtTime(r.end_min)}</td>
                  <td className={r.adjust_pct > 0 ? "font-bold text-amber-600" : "font-bold text-emerald-600"}>{r.adjust_pct > 0 ? "+" : ""}{r.adjust_pct}%</td>
                  <td><form action={archiveAction} className="flex justify-end"><input type="hidden" name="table" value="price_rules" /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value="/portal/pricing" /><Submit className="bk-btn-danger">Remove</Submit></form></td></tr>
              ))}
            </tbody></table></TableWrap>
          ) : <p className="bk-muted text-sm">No rules yet. Every slot uses the service's base price.</p>}
        </Card>
        <Card title="Add a rule">
          <form action={saveRuleAction} className="space-y-3">
            <Field label="Name"><input name="name" required className="bk-input" placeholder="Weeknight peak" /></Field>
            <fieldset><legend className="bk-label">Days</legend><div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1 text-sm"><input type="checkbox" name="day" value={i} defaultChecked /> {d}</label>)}</div></fieldset>
            <div className="grid grid-cols-2 gap-3"><Field label="From"><input name="from" type="time" required className="bk-input" defaultValue="18:00" /></Field><Field label="To"><input name="to" type="time" required className="bk-input" defaultValue="22:00" /></Field></div>
            <Field label="Price change (%)" hint="20 means 20% more. -15 means 15% less."><input name="pct" type="number" required min={-90} max={300} className="bk-input" defaultValue={20} /></Field>
            <Submit>Save rule</Submit>
          </form>
        </Card>
      </div>
    </>
  );
}
