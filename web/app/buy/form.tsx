"use client";

import { useState } from "react";

interface PlanCard {
  id: string;
  name: string;
  blurb: string;
  monthly: number;
  yearly: number | null;
  from: boolean;
}

const rm = (cents: number) => `RM${(cents / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (cents: number) => rm(cents).replace(".00", "");

/** Package, how often to pay and the email for the receipt. The total follows the choice. */
export function BuyFields({ plans, plan: plan0, cycle: cycle0, email }: { plans: PlanCard[]; plan: string; cycle: string; email: string }) {
  const [plan, setPlan] = useState(plan0);
  const [cycle, setCycle] = useState(cycle0);
  const chosen = plans.find((p) => p.id === plan) ?? plans[0];
  const yearly = cycle === "yearly" && chosen.yearly != null;
  const total = yearly ? chosen.yearly! : chosen.monthly;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="bk-card">
        <fieldset>
          <legend className="text-base font-bold text-zinc-950 dark:text-white">1. Choose your package</legend>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {plans.map((p) => (
              <label key={p.id} className="cursor-pointer">
                <input type="radio" name="plan" value={p.id} checked={plan === p.id} onChange={() => setPlan(p.id)} className="peer sr-only" />
                <span className="block h-full rounded-xl border border-zinc-300 p-4 text-sm peer-checked:border-blue-600 peer-checked:bg-blue-50 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 dark:border-zinc-700 dark:peer-checked:bg-blue-950">
                  <span className="block text-base font-bold">{p.name}</span>
                  <span className="mt-0.5 block font-semibold">{p.from ? "From " : ""}{short(p.monthly)} a month</span>
                  <span className="bk-muted mt-2 block text-xs">{p.blurb}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-5">
          <legend className="text-sm font-bold text-zinc-950 dark:text-white">How often to pay</legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="radio" name="cycle" value="monthly" checked={cycle !== "yearly"} onChange={() => setCycle("monthly")} /> Monthly</label>
            <label className="flex items-center gap-2"><input type="radio" name="cycle" value="yearly" checked={cycle === "yearly"} onChange={() => setCycle("yearly")} /> Yearly, pay for 10 months on Starter and Pro</label>
          </div>
          {cycle === "yearly" && chosen.yearly == null ? <p className="bk-muted mt-2 text-xs">{chosen.name} is paid monthly. Yearly pricing for it is on quote.</p> : null}
        </fieldset>
        <div className="mt-5">
          <label className="bk-label" htmlFor="buy-email">Your email</label>
          <input id="buy-email" className="bk-input" type="email" name="email" autoComplete="email" required defaultValue={email} placeholder="you@business.com" />
          <p className="bk-muted mt-1 text-xs">Your receipt goes here, and it becomes your sign-in email.</p>
        </div>
      </section>

      <aside className="bk-card h-fit">
        <h2 className="text-base font-bold text-zinc-950 dark:text-white">Order summary</h2>
        <dl className="mt-4 space-y-2 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3"><dt>{chosen.name} package, {yearly ? "1 year" : "1 month"}</dt><dd className="font-semibold tabular-nums">{rm(total)}</dd></div>
          <div className="bk-muted flex justify-between gap-3 text-xs"><dt>Setup fee</dt><dd>None</dd></div>
          <div className="flex justify-between gap-3 border-t border-zinc-200 pt-3 text-base font-bold text-zinc-950 dark:border-zinc-800 dark:text-white"><dt>Total today</dt><dd className="tabular-nums">{rm(total)}</dd></div>
        </dl>
        <button type="submit" className="bk-btn mt-5 w-full !py-3">Pay {rm(total)} now</button>
        <ul className="mt-4 flex flex-wrap gap-1.5 text-xs font-semibold" aria-label="Ways to pay">
          {["DuitNow QR", "FPX online banking", "Credit and debit card"].map((m) => <li key={m} className="rounded-full border border-zinc-300 px-2.5 py-1 dark:border-zinc-700">{m}</li>)}
        </ul>
        <p className="bk-muted mt-3 text-xs">You pay on a secure HitPay page and come straight back to create your account. Your paid period starts when your business is set up.</p>
      </aside>
    </div>
  );
}
