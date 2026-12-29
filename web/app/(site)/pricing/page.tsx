import { CommissionGraphic } from "@/components/illustrations";
import { Reveal } from "@/components/reveal";
import { soon } from "@/lib/live";
import { COMMISSION_CAP_CENTS, COMMISSION_PCT, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { rm } from "@/lib/util";
import Link from "next/link";
import type { ReactNode } from "react";
import { Check, Chevron, Closing, Faq, h1, h2, h3, lead, wrap } from "../kit";
import { type PlanCard, PlanSwitch } from "../widgets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Packages and pricing", description: "Three packages, sized to your business. Starter RM79, Pro RM149, Multi-branch from RM299 a month. No setup fee." };

const Y = "yes";
const N = "Not included";
const ROWS: [string, string, string, string][] = [
  ["Monthly price", "RM79", "RM149", "From RM299"],
  ["Commission on online bookings", "2%", "2%", "2%"],
  ["Monthly commission cap", "RM100", "RM100", "RM100 per outlet"],
  ["Outlets", "1", "1", "2 included, more on quote"],
  ["Staff accounts", "Up to 5", "Unlimited", "Unlimited"],
  ["Online booking page", Y, Y, Y],
  ["Live slots and calendar", Y, Y, Y],
  ["Counter POS and inventory", Y, Y, Y],
  ["QR check-in", Y, Y, Y],
  ["Invoices by email", Y, Y, Y],
  ["Online payment by DuitNow QR and FPX", Y, Y, Y],
  ["AI Assistant", N, Y, Y],
  ["WhatsApp bot and reminders", N, Y, Y],
  ["Boss on WhatsApp", N, Y, Y],
  ["Peak and off-peak pricing", N, Y, Y],
  ["Staff commissions", N, Y, Y],
  ["Multi-outlet analytics", N, N, Y],
  ["Dedicated onboarding manager", N, N, Y],
  ["API and webhooks", N, N, "On quote"],
];

const FAQ: [string, ReactNode][] = [
  ["Can I try it before I buy?", <>Yes. A {TRIAL_DAYS}-day trial is available with no payment. You can set up your business, take real bookings and decide before it ends. <Link className="font-bold underline-offset-4 hover:underline" href="/auth/register?as=business&trial=1">Start a trial</Link>.</>],
  ["Can I cancel?", <>Yes. On Starter, Pro and Multi-branch you can cancel anytime from Billing in your portal. The founding venue offer is different: it is a fixed one-year agreement, explained on the <Link className="v2-link" href="/launch">founding offer page</Link>.</>],
  ["What does the commission apply to?", <>Only bookings that a customer pays for online. It is {COMMISSION_PCT}% of each one, and it stops at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month. Walk-ins, cash and counter sales carry no commission.</>],
  ["Which payment gateway do you use?", <>Online payments by DuitNow QR and FPX go into your own HitPay account, so the money is yours from the start. Gateway charges are separate from our commission and are between you and the gateway. Online deposits switch on once the gateway is activated for your outlet.</>],
  ["How many staff can use it?", <>Starter includes up to 5 staff accounts. Pro and Multi-branch have unlimited staff accounts.</>],
  ["Can I move between packages?", <>Yes. You can change package from Billing in your portal when you need more automation or more outlets. Multi-branch is priced on a quote, so talk to us first.</>],
  ["Is it cheaper to pay yearly?", <>On Starter and Pro, paying yearly costs the same as 10 months, so 2 months are free: RM790 or RM1,490 a year. Yearly pricing for Multi-branch is on quote.</>],
  ["Who owns my customer data?", <>You do. Your customers, bookings and records remain yours, and you can export them.</>],
  ["When can I reach support?", <>WhatsApp support is available from 9am to 9pm, Malaysia time. You can also email <a className="v2-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a>.</>],
  ["Is there a contract?", <>Not on the standard packages. You pay monthly or yearly and can cancel anytime. Only the founding venue offer has a one-year agreement, in return for Pro with no subscription for 12 months.</>],
];

export default function Pricing() {
  const trial = "Buy now";
  const plans: PlanCard[] = [
    { id: "starter", name: PLANS.starter.name, monthly: "RM79", yearly: "RM790", blurb: PLANS.starter.blurb, points: ["Online booking page", "Live slots and calendar", "Counter POS and inventory", "QR check-in", "Invoices by email", "Online payment by DuitNow QR and FPX", "Up to 5 staff accounts"], href: "/auth/register?as=business&plan=starter", cta: trial, featured: false },
    { id: "pro", name: PLANS.pro.name, monthly: "RM149", yearly: "RM1,490", blurb: PLANS.pro.blurb, points: ["Everything in Starter", "Unlimited staff accounts", "AI Assistant", "WhatsApp bot and reminders", "Boss on WhatsApp", "Peak and off-peak pricing", "Staff commissions"].map(soon), href: "/auth/register?as=business&plan=pro", cta: trial, featured: true },
    { id: "multi", name: PLANS.multi.name, monthly: "From RM299", yearly: null, blurb: PLANS.multi.blurb, points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager", "API and webhooks, on quote"], href: "/contact", cta: "Get a quote", featured: false },
  ];
  return (
    <main>
      <section className={`${wrap} flex flex-col items-center pt-10 text-center sm:pt-16`}>
        <Link href="/launch" className="v2-glass inline-flex min-h-9 items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 text-xs font-bold sm:text-sm">
          <span className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-extrabold leading-none text-white">First 60 venues</span>
          Pro free for 12 months
          <Chevron />
        </Link>
        <h1 className={`${h1} mt-6 max-w-3xl`}>Three packages, sized to your business</h1>
        <p className={`${lead} mt-5 max-w-2xl`}>Every package includes online booking, a counter POS and emailed invoices. You move up when you need more automation or more outlets.</p>
        <PlanSwitch plans={plans} />
        <p className="v2-sub mt-6 text-sm">No setup fee. Cancel anytime. Prices in Malaysian ringgit.</p>
      </section>

      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>You pay commission only when a customer pays you online</h2>
          <p className={`${lead} mt-4`}>The same rule applies on every package. Here it is on a single booking, and across a month.</p>
        </Reveal>
        <div className="v2-art mt-10"><CommissionGraphic /></div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:gap-5">
          <section className="v2-card p-6 sm:p-8">
            <h3 className={h3}>How billing works</h3>
            <ul className="mt-5 space-y-3 text-[0.95rem] leading-relaxed">
              <li className="flex gap-2.5"><Check />Pay monthly by invoice, and cancel anytime.</li>
              <li className="flex gap-2.5"><Check />There is no setup fee, and you can cancel anytime.</li>
              <li className="flex gap-2.5"><Check />Paying yearly on Starter or Pro costs the same as 10 months, so 2 months are free.</li>
            </ul>
          </section>
          <section className="v2-card p-6 sm:p-8">
            <h3 className={h3}>Commission on online bookings</h3>
            <ul className="mt-5 space-y-3 text-[0.95rem] leading-relaxed">
              <li className="flex gap-2.5"><Check />The venue pays {COMMISSION_PCT}% of each booking that a customer pays for online.</li>
              <li className="flex gap-2.5"><Check />Commission is capped at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month, on every package.</li>
              <li className="flex gap-2.5"><Check />Walk-ins, cash and counter sales carry no commission.</li>
              <li className="flex gap-2.5"><Check />Payment gateway charges are separate. On a RM40 online booking, our commission is RM0.80.</li>
            </ul>
          </section>
        </div>
      </section>

      <section className={`${wrap} pt-16 sm:pt-24`}>
        <h2 className={h2}>Compare every feature</h2>
        <div className="v2-card mt-9 overflow-x-auto p-3 sm:p-5">
          <table className="v2-table">
            <thead>
              <tr>
                <th className="w-[34%]">Feature</th>
                <th className="w-[22%]">Starter</th>
                <th className="v2-col w-[22%]">Pro</th>
                <th className="w-[22%]">Multi-branch</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([f, a, b, c]) => (
                <tr key={f}>
                  <th scope="row" className="font-semibold">{soon(f)}</th>
                  {[a, b, c].map((v, i) => (
                    <td key={i} className={`${i === 1 ? "v2-col" : ""} ${v === N ? "v2-sub" : "font-semibold"}`}>
                      {v === Y ? <span role="img" aria-label="Included" className="inline-flex"><Check className="!mt-0 text-blue-600 dark:text-blue-400" /></span> : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3 lg:gap-5">
          <section className="v2-card p-6 sm:p-7">
            <h3 className="text-lg font-extrabold tracking-tight">Which one fits?</h3>
            <ul className="v2-sub mt-4 space-y-3 text-sm leading-relaxed">
              <li><strong className="text-[var(--v2-ink)]">Choose Starter</strong> if you mainly need to replace manual bookings and run a simple counter.</li>
              <li><strong className="text-[var(--v2-ink)]">Choose Pro</strong> if your team earns commission, your rates change by the hour, or WhatsApp takes up your day.</li>
              <li><strong className="text-[var(--v2-ink)]">Choose Multi-branch</strong> if you run a second outlet or are about to open one.</li>
            </ul>
          </section>
          <section className="v2-card p-6 sm:p-7">
            <h3 className="text-lg font-extrabold tracking-tight">Getting started</h3>
            <ol className="v2-sub mt-4 space-y-3 text-sm leading-relaxed">
              {["Tell us your outlets, services or courts, opening hours and prices.", "We help you set up your booking page and staff accounts.", "You test it with your team, then share your booking link with customers."].map((x, k) => (
                <li key={x} className="flex gap-3"><span className="v2-num !h-6 !w-6 !text-xs">{k + 1}</span>{x}</li>
              ))}
            </ol>
          </section>
          <section className="v2-ink-card p-6 sm:p-7">
            <h3 className="text-lg font-extrabold tracking-tight">Talk to us</h3>
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">WhatsApp support is available from 9am to 9pm, Malaysia time.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <a href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer" className="v2-btn-white !min-h-11 !px-4 !text-sm">012-510 9716</a>
              <a href="https://wa.me/60176604771" target="_blank" rel="noopener noreferrer" className="v2-btn-white !min-h-11 !px-4 !text-sm">017-660 4771</a>
            </div>
            <p className="mt-4 text-sm text-zinc-300">Or email <a className="font-bold text-white hover:underline" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a></p>
          </section>
        </div>
      </section>

      <section className={`${wrap} grid gap-x-16 gap-y-8 pt-16 sm:pt-24 lg:grid-cols-[20rem_1fr]`}>
        <div>
          <h2 className={h2}>Asked by venue owners</h2>
          <p className="v2-sub mt-4 text-sm leading-relaxed">Something else on your mind? <Link className="v2-link" href="/contact">Talk to us</Link>. WhatsApp support runs from 9am to 9pm, Malaysia time.</p>
        </div>
        <Faq items={FAQ} />
      </section>

      <Closing title="Get your business booking online today" text="No setup fee. Cancel anytime." img="/images/venues/futsal.jpg">
        <Link href="/auth/register?as=business" className="v2-btn">Buy now</Link>
        <Link href="/contact" className="v2-btn-white">Talk to us</Link>
      </Closing>
    </main>
  );
}
