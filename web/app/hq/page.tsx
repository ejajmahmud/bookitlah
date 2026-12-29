import { Submit, ThemeToggle } from "@/components/client";
import { Badge, Card, Field, Logo, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { mailConfigured, whatsappConfigured } from "@/lib/notify";
import { aiConfigured } from "@/lib/ai";
import { platformKeys } from "@/lib/payments";
import { PLANS, planPriceCents } from "@/lib/plans";
import { requireHq } from "@/lib/session";
import { myNow, rm } from "@/lib/util";
import Link from "next/link";
import { logoutAction } from "../auth/actions";
import { getSetting, GROUPS, type Group, launchState, launchVenues, minPaidMonths } from "@/lib/launch";
import { LAUNCH_INACTIVE_DAYS } from "@/lib/plans";
import { POS_PROVIDERS, posProvider } from "@/lib/integrations";
import { counterQrSettingAction, posDemoAction, impersonateAction, launchSettingAction, markReturnedAction, releasePlaceAction, setPublishedAction, updateBusinessAction } from "./actions";

export const metadata = { title: "Zylax HQ", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Hq({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await requireHq();
  const month = myNow().month;
  const [businesses, totals, leads, strayPayments, errors, audit] = await Promise.all([
    q<any>(
      `SELECT b.*, u.email AS owner_email, u.name AS owner_name,
              (SELECT COUNT(*)::int FROM outlets o WHERE o.business_id = b.id) AS outlets,
              (SELECT COUNT(*)::int FROM bookings k WHERE k.business_id = b.id AND substr(k.date,1,7) = $1 AND k.status IN ('confirmed','checked_in','completed')) AS bookings,
              (SELECT COALESCE(SUM(fee_cents),0)::int FROM commissions c WHERE c.business_id = b.id AND c.month = $1) AS commission,
              (SELECT COALESCE(SUM(total_cents),0)::int FROM sub_invoices i WHERE i.business_id = b.id AND i.status = 'due') AS owing
       FROM businesses b JOIN users u ON u.id = b.owner_user_id ORDER BY b.created_at DESC LIMIT 500`,
      [month]
    ),
    q1<any>(
      `SELECT (SELECT COALESCE(SUM(total_cents),0)::int FROM sub_invoices WHERE status = 'paid' AND to_char(paid_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM') = $1) AS collected,
              (SELECT COALESCE(SUM(fee_cents),0)::int FROM commissions WHERE month = $1) AS commission,
              (SELECT COUNT(*)::int FROM bookings WHERE substr(date,1,7) = $1 AND status IN ('confirmed','checked_in','completed')) AS bookings`,
      [month]
    ),
    q<any>("SELECT * FROM leads ORDER BY created_at DESC LIMIT 10"),
    q<any>("SELECT p.id, p.amount_cents, p.date, p.provider_ref, COALESCE(b.name, o.email, '') AS name FROM payments p LEFT JOIN businesses b ON b.id = p.business_id LEFT JOIN plan_orders o ON o.id = p.plan_order_id WHERE p.purpose IN ('subscription','order') AND p.status = 'refund_due' ORDER BY p.created_at DESC LIMIT 20"),
    q<any>("SELECT path, message, COUNT(*)::int AS n, MAX(created_at) AS last FROM error_log WHERE created_at > now() - interval '7 days' GROUP BY path, message ORDER BY last DESC LIMIT 12"),
    q<any>("SELECT a.*, b.name AS business FROM audit_log a LEFT JOIN businesses b ON b.id = a.business_id WHERE a.action LIKE 'hq.%' ORDER BY a.created_at DESC LIMIT 15"),
  ]);
  const [launch, founders] = await Promise.all([launchState(), launchVenues()]);
  // Packages paid for on the buy page whose buyer has not created the account and business yet.
  const waitingOrders = await q<any>("SELECT id, token, email, plan, cycle, amount_cents, paid_at FROM plan_orders WHERE status = 'paid' ORDER BY paid_at DESC LIMIT 30");
  const posDemos = await q<any>("SELECT c.business_id, c.provider, c.status, b.name FROM pos_connections c JOIN businesses b ON b.id = c.business_id ORDER BY b.name");
  const [counterQrPct, posRequests] = await Promise.all([
    getSetting("counter_qr_commission_pct", ""),
    q<any>("SELECT r.*, b.name AS business FROM integration_requests r JOIN businesses b ON b.id = r.business_id ORDER BY r.created_at DESC LIMIT 30"),
  ]);
  const paying = businesses.filter((b) => b.status === "active" || b.status === "past_due");
  const mrr = paying.reduce((s, b) => s + (b.billing_cycle === "yearly" ? Math.round(planPriceCents(b) / 12) : planPriceCents(b)), 0);
  const sel = p.b ? businesses.find((b) => b.id === p.b) : null;
  const [selOutlets, selInvoices] = sel
    ? await Promise.all([q<any>("SELECT * FROM outlets WHERE business_id = $1 ORDER BY created_at", [sel.id]), q<any>("SELECT * FROM sub_invoices WHERE business_id = $1 ORDER BY created_at DESC LIMIT 12", [sel.id])])
    : [[], []];
  const flag = (ok: boolean, label: string) => <span className="flex items-center gap-2 text-sm"><Badge tone={ok ? "green" : "amber"}>{ok ? "On" : "Off"}</Badge>{label}</span>;
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <header className="flex h-16 items-center justify-between border-b border-zinc-200 bg-white px-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-3"><Logo href="/hq" /><Badge tone="blue">Zylax HQ</Badge></div>
        <div className="flex items-center gap-2"><span className="bk-muted hidden text-xs sm:block">{user.email}</span><ThemeToggle /><form action={logoutAction}><button className="bk-btn-ghost bk-btn-sm">Sign out</button></form></div>
      </header>
      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <PageHeader title="Subscribers" sub={`${businesses.length} businesses · ${month}`} />
        <Notice ok={p.ok} err={p.err} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          <Stat label="Paying" value={paying.length} hint={`${businesses.filter((b) => b.status === "trial").length} on trial`} />
          <Stat label="Monthly recurring" value={rm(mrr)} />
          <Stat label="Collected this month" value={rm(totals?.collected ?? 0)} />
          <Stat label="Commission accrued" value={rm(totals?.commission ?? 0)} hint="Billed next month" />
          <Stat label="Bookings this month" value={totals?.bookings ?? 0} />
        </div>

        {sel ? (
          <Card title={sel.name} sub={`${sel.owner_name} · ${sel.owner_email}`} className="mt-5 border-blue-300 dark:border-blue-800" actions={<Link href="/hq" className="bk-link text-sm">Close</Link>}>
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="space-y-4">
                <form action={updateBusinessAction} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="plan" />
                  <Field label="Package"><select name="plan" className="bk-input" defaultValue={sel.plan}>{Object.entries(PLANS).map(([id, pl]) => <option key={id} value={id}>{pl.name}</option>)}</select></Field>
                  <Field label="Agreement signed by" hint="Only when giving a founding venue place."><input name="signer" className="bk-input" /></Field>
                  <Field label="Billing"><select name="cycle" className="bk-input" defaultValue={sel.billing_cycle}><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></Field>
                  <Field label="Extra outlets on quote" hint="Multi-branch includes 2."><input name="extra" type="number" min={0} className="bk-input" defaultValue={sel.extra_outlets} /></Field>
                  <Field label="Quoted price per period (RM)" hint="Empty uses the list price."><input name="custom" inputMode="decimal" className="bk-input" defaultValue={sel.custom_price_cents != null ? (sel.custom_price_cents / 100).toFixed(2) : ""} /></Field>
                  <div className="sm:col-span-2"><Submit>Save package</Submit></div>
                </form>
                <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <form action={impersonateAction}><input type="hidden" name="id" value={sel.id} /><Submit className="bk-btn-ghost">Open their portal</Submit></form>
                  <form action={updateBusinessAction} className="flex gap-1.5"><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="extend" /><input name="days" type="number" min={1} max={90} defaultValue={14} aria-label="Days" className="bk-input !w-20" /><Submit className="bk-btn-ghost">Extend trial</Submit></form>
                  <form action={updateBusinessAction}><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="invoice" /><Submit className="bk-btn-ghost">Raise invoice</Submit></form>
                  {sel.status === "suspended" || sel.status === "cancelled" ? <form action={updateBusinessAction}><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="activate" /><Submit className="bk-btn-ghost">Activate</Submit></form> : <form action={updateBusinessAction}><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="suspend" /><Submit className="bk-btn-danger" confirm={`Suspend ${sel.name}? Their booking pages go offline.`}>Suspend</Submit></form>}
                </div>
              </div>
              <div className="space-y-4">
                <div><h3 className="bk-label">Outlets</h3><ul className="space-y-2 text-sm">{selOutlets.map((o) => <li key={o.id} className="flex items-center justify-between gap-3"><span><a className="bk-link" href={`/v/${o.slug}`} target="_blank" rel="noopener noreferrer">{o.name}</a> <span className="bk-muted">· {o.area} · gateway {o.gateway_active ? "on" : "off"}</span></span><form action={setPublishedAction}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="to" value={o.published ? "0" : "1"} /><Submit className="bk-btn-ghost bk-btn-sm">{o.published ? "Hide" : "Publish"}</Submit></form></li>)}</ul></div>
                <div><h3 className="bk-label">Invoices</h3>{selInvoices.length ? <ul className="space-y-2 text-sm">{selInvoices.map((i) => <li key={i.id} className="flex items-center justify-between gap-3"><span>{i.number} · {rm(i.total_cents)} <span className="bk-muted">({rm(i.plan_cents)} {i.plan === "exit" ? "exit fee" : "package"}, {rm(i.commission_cents)} commission)</span></span><span className="flex items-center gap-2"><StatusBadge status={i.status} />{i.status === "due" && i.plan === "exit" && i.plan_cents > 0 ? <form action={updateBusinessAction} className="flex gap-1.5"><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="waive_exit" /><input type="hidden" name="invoice" value={i.id} /><input name="reason" required minLength={5} placeholder="Reason, e.g. system fault" aria-label="Reason for waiving" className="bk-input !w-44 !py-1 text-xs" /><Submit className="bk-btn-ghost bk-btn-sm" confirm="Waive the early exit fee on this invoice?">Waive exit fee</Submit></form> : null}{i.status === "due" ? <form action={updateBusinessAction}><input type="hidden" name="id" value={sel.id} /><input type="hidden" name="op" value="mark_paid" /><input type="hidden" name="invoice" value={i.id} /><Submit className="bk-btn-ghost bk-btn-sm" confirm="Mark as paid by bank transfer or cash?">Mark paid</Submit></form> : null}</span></li>)}</ul> : <p className="bk-muted text-sm">None yet.</p>}</div>
              </div>
            </div>
          </Card>
        ) : null}

        <Card title="Founding venue offer" sub={`${launch.totalTaken} of 60 places taken · round ${launch.round} (${launch.perGroup} per group) · ${launch.open ? "open for sign-ups" : "closed"}`} className="mt-5"
          actions={<div className="flex flex-wrap gap-2">
            <form action={launchSettingAction}><input type="hidden" name="op" value={launch.open ? "close" : "open"} /><Submit className="bk-btn-ghost bk-btn-sm">{launch.open ? "Close sign-ups" : "Open sign-ups"}</Submit></form>
            <form action={launchSettingAction}><input type="hidden" name="op" value={launch.round === 1 ? "round2" : "round1"} /><Submit className="bk-btn-ghost bk-btn-sm" confirm={launch.round === 1 ? "Open the other 40 places (15 per group)?" : "Go back to 5 places per group?"}>{launch.round === 1 ? "Open the other 40 places" : "Back to round one"}</Submit></form>
          </div>}>
          <form action={launchSettingAction} className="mb-4 flex flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="op" value="minterm" />
            <label className="flex flex-col gap-1"><span className="font-semibold">Minimum paid months after leaving the free year early</span><input name="months" type="number" min={0} max={24} defaultValue={await minPaidMonths()} className="bk-input !w-28" /></label>
            <Submit className="bk-btn-ghost bk-btn-sm">Save</Submit>
            <span className="bk-muted text-xs">0 means no minimum. A venue that cancels inside the period is invoiced its package price for each month left.</span>
          </form>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(Object.keys(GROUPS) as Group[]).map((g) => <div key={g} className="rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800"><p className="font-semibold">{GROUPS[g]}</p><p className="bk-muted text-xs">{launch.places[g].taken} taken, {launch.places[g].left} open now, 15 in total</p></div>)}
          </div>
          {founders.length ? (
            <TableWrap>
              <table className="bk-table mt-4">
                <thead><tr><th>Founding venue</th><th>Group</th><th>Online payment</th><th>Days since a paid online booking</th><th>Commission so far</th><th>Free until</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {founders.map((f) => (
                    <tr key={f.id}>
                      <td className="font-semibold"><Link className="bk-link" href={`/hq?b=${f.id}`}>{f.name}</Link><div className="bk-muted text-xs font-normal">{f.owner_email}</div></td>
                      <td>{GROUPS[f.launch_group as Group] ?? f.launch_group}</td>
                      <td>{f.gateway ? <Badge tone="green">Connected</Badge> : <Badge tone="amber">Not connected</Badge>}</td>
                      <td className={f.idle_days >= LAUNCH_INACTIVE_DAYS ? "font-bold text-red-600" : f.idle_days >= LAUNCH_INACTIVE_DAYS - 15 ? "font-bold text-amber-600" : ""}>{f.idle_days}</td>
                      <td>{rm(f.commission_total)}</td>
                      <td>{new Date(f.launch_ends_at).toLocaleDateString("en-MY", { dateStyle: "medium" })}</td>
                      <td>{f.idle_days >= LAUNCH_INACTIVE_DAYS ? <form action={releasePlaceAction}><input type="hidden" name="id" value={f.id} /><Submit className="bk-btn-danger" confirm={`Release ${f.name}'s free place? They move to a 14-day Starter trial and are told by email.`}>Release place</Submit></form> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : <p className="bk-muted mt-4 text-sm">No founding venues yet.</p>}
          <p className="bk-muted mt-3 text-xs">Venues are warned by email at {LAUNCH_INACTIVE_DAYS - 15} days without a paid online booking. Releasing a place at {LAUNCH_INACTIVE_DAYS} days is your decision and is never automatic. Round one check: are at least 6 of the 20 taking paid online bookings every week before you open the rest?</p>
        </Card>

        <Card className="mt-5">
          <TableWrap>
            <table className="bk-table">
              <thead><tr><th>Business</th><th>Package</th><th>Status</th><th>Outlets</th><th>Bookings</th><th>Commission</th><th>Owing</th><th>Joined</th><th><span className="sr-only">Manage</span></th></tr></thead>
              <tbody>
                {businesses.map((b) => (
                  <tr key={b.id}>
                    <td className="font-semibold">{b.name}<div className="bk-muted text-xs font-normal">{b.owner_email}</div></td>
                    <td>{PLANS[b.plan as keyof typeof PLANS]?.name ?? b.plan}<div className="bk-muted text-xs">{b.billing_cycle}</div></td>
                    <td><StatusBadge status={b.status} /></td><td>{b.outlets}</td><td>{b.bookings}</td><td>{rm(b.commission)}</td><td className={b.owing ? "font-bold text-amber-600" : ""}>{rm(b.owing)}</td>
                    <td>{new Date(b.created_at).toLocaleDateString("en-MY", { dateStyle: "medium" })}</td>
                    <td><Link className="bk-link" href={`/hq?b=${b.id}`}>Manage</Link></td>
                  </tr>
                ))}
                {businesses.length === 0 ? <tr><td colSpan={9} className="bk-muted py-8 text-center">No businesses have signed up yet.</td></tr> : null}
              </tbody>
            </table>
          </TableWrap>
        </Card>

        {waitingOrders.length ? (
          <Card title="Paid, business not set up yet" sub="These buyers paid on the buy page and have not finished creating their account and business. Their paid period starts when they finish. Send them their link if they ask." className="mt-5 border-blue-300 dark:border-blue-800">
            <TableWrap><table className="bk-table"><thead><tr><th>Email</th><th>Package</th><th>Amount</th><th>Paid</th><th>Their link</th></tr></thead><tbody>
              {waitingOrders.map((o) => <tr key={o.id}><td className="font-semibold">{o.email}</td><td>{PLANS[o.plan as keyof typeof PLANS]?.name ?? o.plan}, {o.cycle}</td><td>{rm(o.amount_cents)}</td><td>{new Date(o.paid_at).toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" })}</td><td><Link className="bk-link" href={`/buy/success?o=${o.token}`}>Open</Link></td></tr>)}
            </tbody></table></TableWrap>
          </Card>
        ) : null}
        {strayPayments.length ? (
          <Card title="Subscription payments to return" sub="Paid through a checkout link that no longer matched an open invoice, for example after a package change. Refund each one from the Zylax HitPay dashboard, then mark it done." className="mt-5 border-amber-300 dark:border-amber-800">
            <TableWrap><table className="bk-table"><thead><tr><th>Business</th><th>Amount</th><th>Date</th><th>HitPay request</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>
              {strayPayments.map((s) => <tr key={s.id}><td className="font-semibold">{s.name}</td><td>{rm(s.amount_cents)}</td><td>{s.date}</td><td className="font-mono text-xs">{s.provider_ref}</td><td><form action={markReturnedAction}><input type="hidden" name="id" value={s.id} /><Submit className="bk-btn-ghost bk-btn-sm" confirm={`Confirm ${rm(s.amount_cents)} has been returned to ${s.name}?`}>Mark returned</Submit></form></td></tr>)}
            </tbody></table></TableWrap>
          </Card>
        ) : null}
        <Card title="Server errors, last 7 days" className="mt-5">
          {errors.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Last seen</th><th>Page</th><th>Error</th><th>Times</th></tr></thead><tbody>
              {errors.map((e, i) => <tr key={i}><td className="whitespace-nowrap">{new Date(e.last).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "short" })}</td><td>{e.path}</td><td className="max-w-xl truncate">{e.message}</td><td>{e.n}</td></tr>)}
            </tbody></table></TableWrap>
          ) : <p className="bk-muted text-sm">No server errors recorded.</p>}
        </Card>
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          <Card title="Counter QR commission" sub="For walk-ins who pay online through the QR at the counter.">
            <form action={counterQrSettingAction} className="flex flex-wrap items-end gap-2 text-sm">
              <label className="flex flex-col gap-1"><span className="font-semibold">Rate (%)</span><input name="pct" inputMode="decimal" defaultValue={counterQrPct} placeholder="Standard" className="bk-input !w-28" /></label>
              <Submit className="bk-btn-ghost bk-btn-sm">Save</Submit>
            </form>
            <p className="bk-muted mt-2 text-xs">Empty charges each venue its standard commission. 0 makes counter QR payments free of commission. Counter QR bookings are for today only.</p>
          </Card>
          <Card title="POS connection requests" sub="Which POS venues want connected.">
            {posRequests.length ? <ul className="space-y-3 text-sm">{posRequests.map((r) => <li key={r.id}><strong>{r.pos_name}</strong> <span className="bk-muted">· {r.business} · {r.by_name}</span>{r.contact ? <div className="bk-muted text-xs">Contact: {r.contact}</div> : null}{r.note ? <p className="mt-0.5 text-zinc-700 dark:text-zinc-300">{r.note}</p> : null}</li>)}</ul> : <p className="bk-muted text-sm">No requests yet.</p>}
          </Card>
          <Card title="Demo POS connection" sub="For sales demos. It uses a simulated till inside BookItLah; no outside POS is called.">
            <form action={posDemoAction} className="space-y-2">
              <input type="hidden" name="to" value="1" />
              <select name="business" required defaultValue="" className="bk-input" aria-label="Business"><option value="" disabled>Choose a business</option>{businesses.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              <select name="provider" defaultValue="zeoniq" className="bk-input" aria-label="POS">{POS_PROVIDERS.filter((x) => x.key !== "other").map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
              <Submit className="bk-btn-ghost bk-btn-sm">Switch on</Submit>
            </form>
            {posDemos.length ? <ul className="mt-3 space-y-2 text-sm">{posDemos.map((d) => (
              <li key={d.business_id} className="flex flex-wrap items-center justify-between gap-2">
                <span><strong>{d.name}</strong> <span className="bk-muted">· {posProvider(d.provider)?.name ?? d.provider} · {d.status === "connected" ? "connected" : "not connected yet"}</span></span>
                <form action={posDemoAction}><input type="hidden" name="to" value="0" /><input type="hidden" name="business" value={d.business_id} /><input type="hidden" name="provider" value={d.provider} /><Submit className="bk-btn-ghost bk-btn-sm" confirm="Remove the demo POS connection and its orders?">Remove</Submit></form>
              </li>
            ))}</ul> : null}
          </Card>
          <Card title="Platform connections">
            <div className="space-y-2">
              {flag(mailConfigured(), "Email (Microsoft 365)")}
              {flag(Boolean(platformKeys()), "HitPay for subscriptions")}
              {flag(whatsappConfigured(), "WhatsApp Cloud API")}
              {flag(aiConfigured(), "AI Assistant")}
              {flag(Boolean(process.env.GOOGLE_CLIENT_ID), "Google sign-in")}
            </div>
          </Card>
          <Card title="Website enquiries">
            {leads.length ? <ul className="space-y-3 text-sm">{leads.map((l) => <li key={l.id}><strong>{l.name}</strong> <span className="bk-muted">· {l.business}</span><div className="bk-muted text-xs">{l.email} {l.phone}</div><p className="mt-0.5 text-zinc-700 dark:text-zinc-300">{l.message}</p></li>)}</ul> : <p className="bk-muted text-sm">No enquiries yet.</p>}
          </Card>
          <Card title="HQ activity">
            {audit.length ? <ul className="space-y-2 text-xs">{audit.map((a) => <li key={a.id}><span className="font-semibold">{a.action}</span> · {a.business ?? ""} · {a.actor}<div className="bk-muted">{a.detail} {new Date(a.created_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "short" })}</div></li>)}</ul> : <p className="bk-muted text-sm">Nothing yet.</p>}
          </Card>
        </div>
      </main>
    </div>
  );
}
