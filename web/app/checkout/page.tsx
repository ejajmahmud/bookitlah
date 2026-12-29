import { Submit } from "@/components/client";
import { Logo, Notice } from "@/components/ui";
import { raiseInvoice } from "@/lib/billing";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { industryOf } from "@/lib/industries";
import { COMMISSION_CAP_CENTS, COMMISSION_PCT, FEATURE_LABEL, PLANS, planPriceCents } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";
import { checkoutPayAction, checkoutPlanAction } from "./actions";

export const metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

const short = (cents: number) => rm(cents).replace(".00", "");

export default async function Checkout({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const b = ctx.business;
  if (b.status !== "unpaid") redirect("/portal/billing");
  // The first invoice is raised at sign-up. Raise it here if that step was interrupted.
  const inv = (await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND status = 'due' ORDER BY created_at LIMIT 1", [b.id])) ?? (await raiseInvoice(b));
  const plan = PLANS[b.plan as "starter" | "pro" | "multi"] ?? PLANS.starter;
  const yearly = b.billing_cycle === "yearly";
  const total = inv?.total_cents ?? planPriceCents(b);
  const ind = industryOf(ctx.outlet);
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <ol className="hidden items-center gap-2 text-xs font-semibold text-zinc-500 sm:flex" aria-label="Steps">
          <li>1. Account</li><li aria-hidden="true">/</li><li>2. Your business</li><li aria-hidden="true">/</li>
          <li className="text-blue-700 dark:text-blue-300" aria-current="step">3. Payment</li>
        </ol>
      </div>
      <h1 className="bk-h1 mt-8">Complete your purchase</h1>
      <p className="bk-muted mt-1 text-sm">{ctx.outlet.name} is set up as a {ind.label.toLowerCase()}. Pay now and your portal and booking page open straight away.</p>
      <div className="mt-6"><Notice ok={p.ok} err={p.err} /></div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="bk-card">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">Your package</h2>
          <form action={checkoutPlanAction} className="mt-4">
            <div className="grid gap-2.5 sm:grid-cols-3">
              {(["starter", "pro", "multi"] as const).map((id) => (
                <label key={id} className="cursor-pointer">
                  <input type="radio" name="plan" value={id} defaultChecked={b.plan === id} className="peer sr-only" />
                  <span className="block h-full rounded-xl border border-zinc-300 p-4 text-sm peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:border-zinc-700 dark:peer-checked:bg-blue-950">
                    <span className="block text-base font-bold">{PLANS[id].name}</span>
                    <span className="mt-0.5 block font-semibold">{id === "multi" ? "From " : ""}{short(PLANS[id].monthlyCents)} a month</span>
                    <span className="bk-muted mt-2 block text-xs">{PLANS[id].blurb}</span>
                  </span>
                </label>
              ))}
            </div>
            <fieldset className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <legend className="sr-only">How often to pay</legend>
              <label className="flex items-center gap-2"><input type="radio" name="cycle" value="monthly" defaultChecked={!yearly} /> Pay monthly</label>
              <label className="flex items-center gap-2"><input type="radio" name="cycle" value="yearly" defaultChecked={yearly} /> Pay yearly, 2 months free on Starter and Pro</label>
              <Submit className="bk-btn-ghost">Update package</Submit>
            </fieldset>
          </form>
          <h3 className="mt-6 text-sm font-bold text-zinc-950 dark:text-white">Included in {plan.name}</h3>
          <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-sm text-zinc-700 sm:grid-cols-2 dark:text-zinc-300">
            {["Online booking page and QR", "Calendar with no double bookings", "Counter POS, invoices and receipts", "Customers, reports and exports", plan.staffLimit ? `Up to ${plan.staffLimit} staff` : "Unlimited staff", ...plan.features.map((f) => FEATURE_LABEL[f])].map((x) => (
              <li key={x} className="flex gap-2"><span aria-hidden="true" className="font-bold text-blue-600">✓</span>{x}</li>
            ))}
          </ul>
          <p className="bk-muted mt-4 text-xs">Online bookings your customers pay for carry {COMMISSION_PCT}% commission, capped at {short(COMMISSION_CAP_CENTS)} per outlet each month. Walk-ins, cash and counter sales carry none.</p>
        </section>

        <aside className="bk-card h-fit">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt>{plan.name} package, {yearly ? "1 year" : "1 month"}</dt><dd className="font-semibold tabular-nums">{rm(inv?.plan_cents ?? planPriceCents(b))}</dd></div>
            {inv ? <div className="bk-muted flex justify-between gap-3 text-xs"><dt>Period</dt><dd>{inv.period_start} to {inv.period_end}</dd></div> : null}
            {inv?.commission_cents ? <div className="flex justify-between gap-3"><dt>Commission on earlier online bookings</dt><dd className="font-semibold tabular-nums">{rm(inv.commission_cents)}</dd></div> : null}
            <div className="flex justify-between gap-3 border-t border-zinc-200 pt-3 text-base font-bold text-zinc-950 dark:border-zinc-800 dark:text-white"><dt>Total today</dt><dd className="tabular-nums">{rm(total)}</dd></div>
          </dl>
          {inv ? <p className="bk-muted mt-2 text-xs">Invoice {inv.number}</p> : null}
          <form action={checkoutPayAction} className="mt-5"><Submit className="bk-btn w-full !py-3">Pay {rm(total)} now</Submit></form>
          <ul className="mt-4 flex flex-wrap gap-1.5 text-xs font-semibold" aria-label="Ways to pay">
            {["DuitNow QR", "FPX online banking", "Credit and debit card"].map((m) => <li key={m} className="rounded-full border border-zinc-300 px-2.5 py-1 dark:border-zinc-700">{m}</li>)}
          </ul>
          <p className="bk-muted mt-3 text-xs">You pay on a secure HitPay page and come straight back here. A receipt is emailed to {ctx.user.email}.</p>
          <p className="bk-muted mt-3 text-xs">By paying you accept the <Link className="bk-link" href="/terms" target="_blank">Terms of Service</Link>. Renews {yearly ? "each year" : "each month"} by invoice; cancel anytime from Billing.</p>
        </aside>
      </div>
      <p className="bk-muted mt-6 text-center text-xs">Need help paying? WhatsApp or call 012-510 9716, 9am to 9pm.</p>
    </main>
  );
}
