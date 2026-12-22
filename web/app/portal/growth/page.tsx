import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { planPriceCents } from "@/lib/plans";
import { revenueRecovered } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { myNow, rm } from "@/lib/util";
import { campaignAction, savePassAction, useCreditAction, waitlistDoneAction } from "../biz-actions";
import { archiveAction } from "../manage-actions";

export const metadata = { title: "Fill and win back" };

export default async function Growth({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager", feature: "growth" });
  const month = myNow().month;
  const [rec, waiting, passes, held, lapsed, reviews] = await Promise.all([
    revenueRecovered(ctx.business.id, month),
    q<any>("SELECT w.*, s.name AS service_name FROM waitlist w LEFT JOIN services s ON s.id = w.service_id WHERE w.outlet_id = $1 AND w.status IN ('waiting','offered') AND w.date >= $2 ORDER BY w.date, w.created_at LIMIT 50", [ctx.outlet.id, myNow().date]),
    q<any>("SELECT * FROM passes WHERE outlet_id = $1 AND active ORDER BY name", [ctx.outlet.id]),
    q<any>(
      `SELECT cp.id, cp.credits_left, cp.expires_at, p.name AS pass_name, c.name, c.phone FROM customer_passes cp JOIN passes p ON p.id = cp.pass_id JOIN customers c ON c.id = cp.customer_id
       WHERE p.outlet_id = $1 AND cp.credits_left > 0 AND cp.expires_at >= $2 ORDER BY cp.expires_at LIMIT 50`,
      [ctx.outlet.id, myNow().date]
    ),
    q<any>("SELECT COUNT(*)::int AS c FROM customers WHERE business_id = $1 AND marketing_ok AND last_visit_at < now() - interval '21 days'", [ctx.business.id]),
    q<any>("SELECT ROUND(AVG(rating)::numeric,1)::float AS avg, COUNT(*)::int AS n FROM reviews WHERE outlet_id = $1", [ctx.outlet.id]),
  ]);
  const fee = planPriceCents(ctx.business);
  return (
    <>
      <PageHeader title="Fill and win back" sub="Offers for quiet hours, the waitlist, lapsed customers, reviews and prepaid packages." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Revenue recovered this month" value={rm(rec.total)} hint={`Against ${rm(fee)} for your package`} />
        <Stat label="Bookings after an offer" value={rec.nudged?.n ?? 0} hint={rm(rec.nudged?.cents ?? 0)} />
        <Stat label="Filled from the waitlist" value={rec.waitlisted?.n ?? 0} hint={rm(rec.waitlisted?.cents ?? 0)} />
        <Stat label="No-show deposits kept" value={rm(rec.kept?.cents ?? 0)} hint={`${rec.kept?.n ?? 0} bookings`} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Send an offer" sub="Goes by WhatsApp where connected, otherwise by email. Each customer is contacted at most once every 3 days, and only if they accept offers.">
          <form action={campaignAction} className="space-y-3">
            <Field label="Who"><select name="audience" className="bk-input"><option value="recent">Visited in the last 30 days (slot filler)</option><option value="lapsed">Not seen for 21 days or more ({lapsed[0]?.c ?? 0} customers, win-back)</option><option value="all">Everyone who accepts offers</option></select></Field>
            <Field label="Offer"><textarea name="text" required minLength={10} maxLength={300} rows={3} className="bk-input" placeholder="Courts free this afternoon, 2pm to 5pm. Book today and get 15% off." /></Field>
            <Submit confirm="Send this offer now?">Send offer</Submit>
          </form>
          <p className="bk-muted mt-3 text-xs">Win-back messages also go out by themselves each morning to customers who have not returned for 21 days. Review requests are sent after each completed visit. Current rating: {reviews[0]?.avg ?? "none yet"}{reviews[0]?.n ? ` from ${reviews[0].n} reviews` : ""}.</p>
        </Card>
        <Card title="Waitlist" sub="When a booking is cancelled, everyone waiting for that time is told at once.">
          {waiting.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Date</th><th>Name</th><th>Contact</th><th>Service</th><th>Status</th><th><span className="sr-only">Remove</span></th></tr></thead><tbody>
              {waiting.map((w) => <tr key={w.id}><td>{w.date}</td><td className="font-semibold">{w.name}</td><td>{w.phone ? `+${w.phone}` : w.email}</td><td>{w.service_name ?? "Any"}</td><td className="capitalize">{w.status}</td><td><form action={waitlistDoneAction}><input type="hidden" name="id" value={w.id} /><Submit className="bk-btn-danger">Remove</Submit></form></td></tr>)}
            </tbody></table></TableWrap>
          ) : <p className="bk-muted text-sm">Nobody is waiting. Customers can join from your booking page when a day is full.</p>}
        </Card>
        <Card title="Packages and memberships" sub="Prepaid visits. Sell them from the POS, then use one credit per visit.">
          {passes.length ? <ul className="mb-4 space-y-2 text-sm">{passes.map((x) => <li key={x.id} className="flex items-center justify-between gap-3"><span><strong>{x.name}</strong> <span className="bk-muted">· {x.credits} visits · {rm(x.price_cents)} · valid {x.valid_days} days · {x.kind}</span></span><form action={archiveAction}><input type="hidden" name="table" value="passes" /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value="/portal/growth" /><Submit className="bk-btn-danger">Remove</Submit></form></li>)}</ul> : null}
          <form action={savePassAction} className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2"><input name="name" required className="bk-input" placeholder="10 haircuts" /></Field>
            <Field label="Type"><select name="kind" className="bk-input"><option value="package">Package</option><option value="membership">Membership</option></select></Field>
            <Field label="Visits included"><input name="credits" type="number" min={1} required className="bk-input" defaultValue={10} /></Field>
            <Field label="Price (RM)"><input name="price" inputMode="decimal" required className="bk-input" /></Field>
            <Field label="Valid for (days)"><input name="days" type="number" min={1} required className="bk-input" defaultValue={90} /></Field>
            <div className="sm:col-span-2"><Submit>Save package</Submit></div>
          </form>
        </Card>
        <Card title="Credits customers hold">
          {held.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Customer</th><th>Package</th><th>Left</th><th>Expires</th><th><span className="sr-only">Use</span></th></tr></thead><tbody>
              {held.map((h) => <tr key={h.id}><td className="font-semibold">{h.name}<div className="bk-muted text-xs font-normal">{h.phone ? `+${h.phone}` : ""}</div></td><td>{h.pass_name}</td><td>{h.credits_left}</td><td>{h.expires_at}</td><td><form action={useCreditAction}><input type="hidden" name="id" value={h.id} /><Submit className="bk-btn-ghost bk-btn-sm" confirm={`Use one credit for ${h.name}?`}>Use one</Submit></form></td></tr>)}
            </tbody></table></TableWrap>
          ) : <p className="bk-muted text-sm">No active packages yet.</p>}
        </Card>
      </div>
    </>
  );
}
