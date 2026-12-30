import { Submit } from "@/components/client";
import { soon } from "@/lib/live";
import { Badge, Card, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { syncPayment } from "@/lib/payments";
import { COMMISSION_CAP_CENTS, commissionTerms, FEATURE_LABEL, type Feature, LAUNCH_INACTIVE_DAYS, PLANS, planOf, planPriceCents, trialDaysLeft } from "@/lib/plans";
import { exitFeeCents, launchStatus, minPaidMonths, minTermMonthsLeft, monthsLeft } from "@/lib/launch";
import Link from "next/link";
import { redirect } from "next/navigation";
import { portalCtx } from "@/lib/session";
import { myNow, rm } from "@/lib/util";
import { autopayAvailable, autopayOn, confirmAutopay } from "@/lib/autopay";
import { autopayStartAction, autopayStopAction, cancelSubscriptionAction, changePlanAction, nextPlanAction, payInvoiceAction } from "../biz-actions";

export const metadata = { title: "Billing" };

export default async function Billing({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  let ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  if (p.paid) {
    const pay = await q1<any>("SELECT id FROM payments WHERE id = $1 AND business_id = $2 AND purpose = 'subscription'", [p.paid, ctx.business.id]);
    if (pay) { await syncPayment(pay.id); ctx = await portalCtx({ minRole: "owner", allowSuspended: true }); }
  }
  let b = ctx.business;
  if (b.status === "unpaid") redirect("/checkout");
  // Back from saving a card, or a card still being confirmed: ask the gateway whether it is attached.
  if (b.autopay_status === "pending") b = (await confirmAutopay(b.id)) ?? b;
  const auto = autopayOn(b);
  const month = myNow().month;
  const [invoices, com] = await Promise.all([
    q<any>("SELECT * FROM sub_invoices WHERE business_id = $1 ORDER BY created_at DESC LIMIT 24", [b.id]),
    q<any>("SELECT o.name, COALESCE(SUM(c.fee_cents),0)::int AS fee, COALESCE(SUM(c.base_cents),0)::int AS base FROM outlets o LEFT JOIN commissions c ON c.outlet_id = o.id AND c.month = $2 WHERE o.business_id = $1 GROUP BY o.id, o.name ORDER BY o.name", [b.id, month]),
  ]);
  const due = invoices.find((i) => i.status === "due");
  const launch = b.plan === "launch";
  const terms = commissionTerms(b);
  const minMonths = launch ? await minPaidMonths() : 0;
  const owedMonths = !launch && (b.plan === "starter" || b.plan === "pro") ? minTermMonthsLeft(b.min_term_until) : 0;
  const ls = launch ? await launchStatus(b.id) : null;
  const launchDaysLeft = ls?.days_left ?? 0;
  const idleDays = ls?.idle_days ?? 0;
  const upgrade = p.upgrade && p.upgrade in FEATURE_LABEL ? FEATURE_LABEL[p.upgrade as Feature] : p.upgrade ? "That feature" : null;
  return (
    <>
      <PageHeader title="Billing" sub="Your package, invoices and commission." />
      <Notice ok={p.ok ?? (p.paid && b.status === "active" ? "Payment received. Thank you." : undefined)} err={p.err} />
      {upgrade ? <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">{upgrade} is part of a higher package. Choose one below to switch it on.</div> : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Stat label="Package" value={planOf(b).name} hint={launch ? "RM0 subscription, Pro package" : `${rm(planPriceCents(b))} ${b.billing_cycle === "yearly" ? "a year" : "a month"}`} />
        <Stat label="Status" value={<StatusBadge status={b.status} />} hint={launch ? `${launchDaysLeft} days left in your free year` : b.status === "trial" ? `${trialDaysLeft(b)} days left in your free trial` : b.current_period_end ? `Paid until ${new Date(b.current_period_end).toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" })}` : undefined} />
        <Stat label="Commission this month" value={rm(com.reduce((s, c) => s + c.fee, 0))} hint={terms.capCents == null ? `${terms.pct}% of bookings paid online, no cap` : `2% of online bookings, capped at ${rm(COMMISSION_CAP_CENTS)} per outlet`} />
      </div>

      {launch ? (
        <Card title="Founding venue offer" sub={`Free until ${new Date(b.launch_ends_at).toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" })}.`} className="mt-5" actions={<Link href="/portal/billing/agreement" className="bk-link text-sm">View your agreement</Link>}>
          <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
            <li>The Pro package with no subscription for 12 months, under a one-year agreement. You pay 5% of every successful booking paid online, with no cap. Cash, walk-ins and counter sales carry nothing.</li>
            <li>Commission is invoiced at the start of each month for the month before.</li>
            <li>Keep at least one paid online booking every {LAUNCH_INACTIVE_DAYS} days to keep your place. {ls?.had_booking ? `Your last one was ${idleDays} day${idleDays === 1 ? "" : "s"} ago.` : `You have not had one yet, ${idleDays} day${idleDays === 1 ? "" : "s"} in.`}</li>
            <li>Taking more than about RM5,000 a month online? Paying for Pro at RM149 with 2% capped at RM100 costs you less. You can move at any time, below, with no exit fee.</li>
            <li>Ending the agreement before the year is up carries an early exit fee of RM149 for each month left: {rm(exitFeeCents(b.launch_ends_at))} today, for {monthsLeft(b.launch_ends_at)} months. It is waived if you leave because BookItLah was at fault.</li>
          </ul>
          <form action={nextPlanAction} className="mt-4 flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <label className="text-sm"><span className="bk-label">When the free year ends, move me to</span><select name="next" defaultValue={b.next_plan === "starter" ? "starter" : "pro"} className="bk-input"><option value="pro">Pro, RM149 a month</option><option value="starter">Starter, RM79 a month</option></select></label>
            <Submit className="bk-btn-ghost">Save choice</Submit>
          </form>
        </Card>
      ) : null}

      {due ? (
        <Card title={`Invoice ${due.number} is due`} sub={due.plan === "exit" ? `Due by ${due.due_date}. Leaving because of a fault in BookItLah? Contact us on 012-510 9716 and we will review the fee.` : `Due by ${due.due_date}. The account pauses 7 days after an invoice goes unpaid.`} className="mt-5 border-amber-300 dark:border-amber-800">
          <dl className="grid max-w-md grid-cols-2 gap-y-1 text-sm"><dt>{due.plan === "exit" ? "Early exit fee, founding venue agreement" : `${PLANS[due.plan as keyof typeof PLANS]?.name ?? due.plan} package${due.plan_cents ? `, ${due.period_start} to ${due.period_end}` : ""}`}</dt><dd className="text-right">{rm(due.plan_cents)}</dd><dt>Commission on earlier online bookings</dt><dd className="text-right">{rm(due.commission_cents)}</dd><dt className="font-bold">Total</dt><dd className="text-right font-bold">{rm(due.total_cents)}</dd></dl>
          <form action={payInvoiceAction} className="mt-4"><input type="hidden" name="id" value={due.id} /><Submit>Pay {rm(due.total_cents)} now</Submit></form>
        </Card>
      ) : null}
      {!launch && !(due && due.plan !== "exit") && ["trial", "cancelled", "suspended"].includes(b.status) ? (
        <Card title={b.status === "trial" ? "Subscribe now" : "Restart your subscription"} sub={b.status === "trial" ? "You can keep using the trial until it ends, or subscribe today." : "Pay for the next period to switch your account back on. Your data is all still here."} className="mt-5">
          <form action={payInvoiceAction}><input type="hidden" name="new" value="1" /><Submit>Create invoice and pay {rm(planPriceCents(b))}</Submit></form>
        </Card>
      ) : null}

      {autopayAvailable() && b.status !== "cancelled" ? (
        <Card title="Auto-renew" sub="Optional. Save a card once and each invoice is paid from it on the day it is raised." className="mt-5" actions={<Badge tone={auto ? "green" : b.autopay_status === "failed" ? "amber" : "zinc"}>{auto ? "On" : b.autopay_status === "failed" ? "Card declined" : b.autopay_status === "pending" ? "Not finished" : "Off"}</Badge>}>
          {auto ? (
            <>
              <p className="text-sm text-zinc-700 dark:text-zinc-300">Your <strong>{b.autopay_card}</strong> is charged when an invoice is raised{!launch && b.current_period_end ? <>: next on <strong>{new Date(b.current_period_end).toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" })}</strong>, {rm(planPriceCents({ ...b, plan: b.pending_plan ?? b.plan, billing_cycle: b.pending_cycle ?? b.billing_cycle }))} plus any commission due</> : null}. We email you 3 days before, and a receipt after. If the bank declines the card, nothing is taken and you pay that invoice by hand.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={autopayStartAction}><Submit className="bk-btn-ghost">Change card</Submit></form>
                <form action={autopayStopAction}><Submit className="bk-btn-ghost" confirm="Switch auto-renew off and remove your card?">Switch off</Submit></form>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-700 dark:text-zinc-300">{b.autopay_status === "failed" ? `The bank declined your ${b.autopay_card || "saved card"} on the last invoice, so nothing was taken and auto-renew is on hold. Save a card again to switch it back on.` : b.autopay_status === "pending" ? "The card was not saved, so auto-renew is still off. You can try again." : "Auto-renew is off. Each invoice waits for you to pay it by DuitNow QR, FPX or card, and the account pauses if one is unpaid after 7 days."}</p>
              <ul className="bk-muted mt-3 list-disc space-y-1 pl-5 text-xs">
                <li>Your card is saved with HitPay, our payment provider. BookItLah never sees or stores the card number.</li>
                <li>Credit and debit cards only. DuitNow QR and FPX cannot be charged automatically.</li>
                <li>Nothing is charged when you save the card. You can switch auto-renew off at any time.</li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={autopayStartAction}><Submit>{b.autopay_status === "failed" ? "Save a card again" : "Switch on auto-renew"}</Submit></form>
                {b.autopay_status ? <form action={autopayStopAction}><Submit className="bk-btn-ghost">Clear</Submit></form> : null}
              </div>
            </>
          )}
        </Card>
      ) : null}

      <Card title={launch ? "Move to a paid package early" : "Change package"} sub={launch ? "Your commission drops from 5% to 2%, capped at RM100 per outlet, and billing starts today. This cannot be reversed." : undefined} className="mt-5">
        <form action={changePlanAction} className="grid gap-3 lg:grid-cols-3">
          {((launch ? ["starter", "pro"] : ["starter", "pro", "multi"]) as ("starter" | "pro" | "multi")[]).map((id) => (
            <label key={id} className="cursor-pointer">
              <input type="radio" name="plan" value={id} defaultChecked={b.plan === id} className="peer sr-only" />
              <span className="block h-full rounded-xl border border-zinc-300 p-4 text-sm peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:border-zinc-700 dark:peer-checked:bg-blue-950">
                <span className="flex items-center justify-between"><span className="text-base font-bold">{PLANS[id].name}</span>{b.plan === id ? <Badge tone="blue">Current</Badge> : null}</span>
                <span className="mt-1 block font-semibold">{id === "multi" ? "From " : ""}{rm(PLANS[id].monthlyCents).replace(".00", "")} a month{PLANS[id].yearlyCents ? `, or ${rm(PLANS[id].yearlyCents!).replace(".00", "")} a year` : ", yearly on quote"}</span>
                <span className="bk-muted mt-2 block text-xs">{soon(PLANS[id].blurb)}</span>
              </span>
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-4 lg:col-span-3">
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="cycle" value="monthly" defaultChecked={b.billing_cycle !== "yearly"} /> Pay monthly</label>
            <label className="flex items-center gap-2 text-sm"><input type="radio" name="cycle" value="yearly" defaultChecked={b.billing_cycle === "yearly"} /> Pay yearly, 2 months free on Starter and Pro</label>
            {launch ? <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="confirm_leave" /> I am leaving the founding venue offer{minMonths ? `, and I will stay on a paid package for at least ${minMonths} months` : ""}</label> : null}
            <Submit confirm={launch ? "Leave the founding venue offer and start paying today?" : undefined}>{launch ? "Move to this package" : "Save package"}</Submit>
          </div>
        </form>
        <p className="bk-muted mt-3 text-xs">{launch ? "Your first invoice is raised today and any commission already earned at 5% is added to it." : "A change applies from your next invoice. For Multi-branch with more than 2 outlets, contact us for a quote on 012-510 9716."}</p>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title={`Commission in ${month}`}>
          <TableWrap><table className="bk-table"><thead><tr><th>Outlet</th><th>Paid online by customers</th><th>Commission</th></tr></thead><tbody>
            {com.map((c) => <tr key={c.name}><td className="font-semibold">{c.name}</td><td>{rm(c.base)}</td><td>{rm(c.fee)}{c.fee >= COMMISSION_CAP_CENTS ? " (cap reached)" : ""}</td></tr>)}
          </tbody></table></TableWrap>
          <p className="bk-muted mt-3 text-xs">Walk-ins, cash and counter sales carry no commission. Each month's commission is added to the following invoice. <Link className="bk-link" href={`/portal/billing/commission?month=${month}`}>Open the full statement</Link></p>
        </Card>
        <Card title="Invoices">
          {invoices.length ? <TableWrap><table className="bk-table"><thead><tr><th>Number</th><th>Period</th><th>Total</th><th>Status</th></tr></thead><tbody>
            {invoices.map((i) => <tr key={i.id}><td className="font-semibold">{i.number}{i.plan === "exit" ? <div className="bk-muted text-xs font-normal">Early exit fee</div> : i.plan_cents === 0 ? <div className="bk-muted text-xs font-normal">Commission only</div> : null}</td><td>{i.period_start} to {i.period_end}</td><td>{rm(i.total_cents)}</td><td><StatusBadge status={i.status} /> <Link className="bk-link ml-1 text-xs" href={`/checkout/receipt/${i.id}`}>{i.status === "paid" ? "Receipt" : "View"}</Link></td></tr>)}
          </tbody></table></TableWrap> : <p className="bk-muted text-sm">{launch ? "No invoices yet. Commission is invoiced at the start of each month for the month before." : "No invoices yet. Your first one is raised when the trial ends."}</p>}
        </Card>
      </div>
      {["active", "trial", "past_due"].includes(b.status) ? (
        <form action={cancelSubscriptionAction} className="mt-8"><Submit className="bk-btn-danger" confirm={launch ? `End your founding venue agreement early? Online booking stops straight away and an early exit fee of ${rm(exitFeeCents(b.launch_ends_at))} is invoiced (RM149 for each of the ${monthsLeft(b.launch_ends_at)} months left).` : owedMonths ? `Cancel your subscription? Online booking stops straight away. You are inside your minimum period, so ${rm(owedMonths * PLANS[b.plan as "starter" | "pro"].monthlyCents)} is invoiced for the ${owedMonths} month${owedMonths === 1 ? "" : "s"} left.` : "Cancel your subscription? Online booking stops straight away. Your data is kept."}>{launch ? "End agreement early" : "Cancel subscription"}</Submit></form>
      ) : null}
    </>
  );
}
