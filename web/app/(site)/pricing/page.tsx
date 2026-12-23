import { Arrow, CommissionGraphic, eyebrowCls, h1Cls, h2Cls, leadCls, SectionHead, Tick } from "@/components/illustrations";
import { COMMISSION_CAP_CENTS, COMMISSION_PCT, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { rm } from "@/lib/util";
import { soon } from "@/lib/live";
import Link from "next/link";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Packages and pricing", description: "Three packages, sized to your business. Starter RM79, Pro RM149, Multi-branch from RM299 a month. 14-day free trial." };

const Y = "✓";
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
  ["Online deposits*", Y, Y, Y],
  ["AI Assistant", N, Y, Y],
  ["WhatsApp bot and reminders", N, Y, Y],
  ["Boss on WhatsApp", N, Y, Y],
  ["Peak and off-peak pricing", N, Y, Y],
  ["Staff commissions", N, Y, Y],
  ["Multi-outlet analytics", N, N, Y],
  ["Dedicated onboarding manager", N, N, Y],
  ["API and webhooks", N, N, "On quote"],
];

const CARDS = [
  { id: "starter" as const, price: "RM79", per: "a month", alt: "or RM790 a year", points: ["Online booking page", "Live slots and calendar", "Counter POS and inventory", "QR check-in", "Invoices by email", "Online deposits*", "Up to 5 staff accounts"] },
  { id: "pro" as const, price: "RM149", per: "a month", alt: "or RM1,490 a year", points: ["Everything in Starter", "Unlimited staff accounts", "AI Assistant", "WhatsApp bot and reminders", "Boss on WhatsApp", "Peak and off-peak pricing", "Staff commissions"] },
  { id: "multi" as const, price: "From RM299", per: "a month", alt: "yearly on quote", points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager", "API and webhooks, on quote"] },
];

const FAQ: [string, ReactNode][] = [
  ["How does the free trial work?", <>Every package starts with a {TRIAL_DAYS}-day free trial. There is no setup fee. You can set up your venue, take real bookings and decide before the trial ends.</>],
  ["Can I cancel?", <>Yes. On Starter, Pro and Multi-branch you can cancel anytime from Billing in your portal. The founding venue offer is different: it is a fixed one-year agreement, explained on the <Link className="bk-link" href="/launch">founding offer page</Link>.</>],
  ["What does the commission apply to?", <>Only bookings that a customer pays for online. It is {COMMISSION_PCT}% of each one, and it stops at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month. Walk-ins, cash and counter sales carry no commission.</>],
  ["Which payment gateway do you use?", <>Online payments by DuitNow QR and FPX go into your own HitPay account, so the money is yours from the start. Gateway charges are separate from our commission and are between you and the gateway. Online deposits switch on once the gateway is activated for your outlet.</>],
  ["How many staff can use it?", <>Starter includes up to 5 staff accounts. Pro and Multi-branch have unlimited staff accounts.</>],
  ["Can I move between packages?", <>Yes. You can change package from Billing in your portal when you need more automation or more outlets. Multi-branch is priced on a quote, so talk to us first.</>],
  ["Is it cheaper to pay yearly?", <>On Starter and Pro, paying yearly costs the same as 10 months, so 2 months are free: RM790 or RM1,490 a year. Yearly pricing for Multi-branch is on quote.</>],
  ["Who owns my customer data?", <>You do. Your customers, bookings and records remain yours, and you can export them.</>],
  ["When can I reach support?", <>WhatsApp support is available from 9am to 9pm, Malaysia time. You can also email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a>.</>],
  ["Is there a contract?", <>Not on the standard packages. You pay monthly or yearly and can cancel anytime. Only the founding venue offer has a one-year agreement, in return for Pro with no subscription for 12 months.</>],
];

export default function Pricing() {
  return (
    <main>
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
        <header className="max-w-3xl">
          <p className={eyebrowCls}>Packages and pricing</p>
          <h1 className={`${h1Cls} mt-4`}>Three packages, sized to your business</h1>
          <p className={`${leadCls} mt-5 max-w-2xl`}>Every package includes online booking, a counter POS and emailed invoices. You move up when you need more automation or more outlets.</p>
        </header>

        <Link href="/launch" className="group mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl bg-blue-700 px-6 py-5 text-white transition-colors hover:bg-blue-800 sm:px-8">
          <span className="min-w-0"><span className="block text-xs font-bold uppercase tracking-widest text-blue-200">Founding venue offer</span><span className="mt-1 block text-balance text-lg font-bold">First 60 venues: Pro free for 12 months. Pay 5% only on bookings paid online.</span></span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-blue-700">See the offer<Arrow /></span>
        </Link>

        <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
          {CARDS.map((c) => {
            const pro = c.id === "pro";
            return (
              <section key={c.id} className={`flex flex-col rounded-3xl border p-6 sm:p-8 ${pro ? "border-blue-600 bg-blue-600 text-white shadow-xl shadow-blue-600/20" : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"}`}>
                <div className="flex min-h-7 items-center justify-between gap-3">
                  <h2 className={`text-lg font-bold ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{PLANS[c.id].name}</h2>
                  {pro ? <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold leading-none text-blue-700">Recommended</span> : null}
                </div>
                <p className="mt-5 flex flex-wrap items-baseline gap-x-2"><span className={`text-4xl font-extrabold tracking-tight ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{c.price}</span><span className={pro ? "text-blue-100" : "bk-muted"}>{c.per}</span></p>
                <p className={`mt-1 text-sm ${pro ? "text-blue-100" : "bk-muted"}`}>{c.alt}</p>
                <p className={`mt-5 text-sm leading-relaxed lg:min-h-[5rem] ${pro ? "text-blue-50" : "text-zinc-700 dark:text-zinc-300"}`}>{PLANS[c.id].blurb}</p>
                <ul className={`mt-6 flex-1 space-y-2.5 border-t pt-6 text-sm ${pro ? "border-white/20 text-white" : "border-zinc-200 text-zinc-800 dark:border-zinc-800 dark:text-zinc-200"}`}>
                  {c.points.map((pt) => <li key={pt} className="flex items-start gap-2.5"><Tick className={`mt-0.5 ${pro ? "text-white" : "text-blue-600 dark:text-blue-400"}`} /><span>{soon(pt)}</span></li>)}
                </ul>
                <Link href={c.id === "multi" ? "/contact" : `/auth/register?as=business`} className={`mt-8 inline-flex items-center justify-center whitespace-nowrap rounded-lg px-4 py-3 text-sm font-bold transition-colors ${pro ? "bg-white text-blue-700 hover:bg-blue-50" : "bg-blue-600 text-white hover:bg-blue-700"}`}>
                  {c.id === "multi" ? "Get a quote" : `Start ${TRIAL_DAYS}-day free trial`}
                </Link>
              </section>
            );
          })}
        </div>
        <p className="bk-muted mt-4 text-xs">* Available once the payment gateway is activated for your outlet.</p>
      </section>

      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <SectionHead eyebrow="Commission" title="You pay commission only when a customer pays you online">
            The same rule applies on every package. Here it is on a single booking, and across a month.
          </SectionHead>
          <CommissionGraphic className="mt-12" />
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <section className="bk-card !p-6 sm:!p-8">
              <h3 className="bk-h2">How billing works</h3>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                <li>Start with a {TRIAL_DAYS}-day free trial.</li>
                <li>There is no setup fee, and you can cancel anytime.</li>
                <li>Paying yearly on Starter or Pro costs the same as 10 months, so 2 months are free.</li>
              </ul>
            </section>
            <section className="bk-card !p-6 sm:!p-8">
              <h3 className="bk-h2">Commission on online bookings</h3>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                <li>The venue pays {COMMISSION_PCT}% of each booking that a customer pays for online.</li>
                <li>Commission is capped at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month, on every package.</li>
                <li>Walk-ins, cash and counter sales carry no commission.</li>
                <li>Payment gateway charges are separate. On a RM40 online booking, our commission is RM0.80.</li>
              </ul>
            </section>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <h2 className={h2Cls}>Compare every feature</h2>
        <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-900 dark:border-zinc-200">
                <th className="w-[34%] px-5 py-4 font-bold">Feature</th>
                <th className="w-[22%] px-5 py-4 font-bold">Starter</th>
                <th className="w-[22%] bg-blue-50 px-5 py-4 font-bold dark:bg-blue-950">Pro</th>
                <th className="w-[22%] px-5 py-4 font-bold">Multi-branch</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([f, a, b, c]) => (
                <tr key={f} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                  <th scope="row" className="px-5 py-3 font-semibold text-zinc-900 dark:text-zinc-100">{soon(f as string)}</th>
                  {[a, b, c].map((v, i) => (
                    <td key={i} className={`px-5 py-3 align-middle ${i === 1 ? "bg-blue-50 dark:bg-blue-950" : ""} ${v === N ? "text-zinc-500 dark:text-zinc-500" : v === Y ? "font-bold text-blue-600 dark:text-blue-400" : "text-zinc-800 dark:text-zinc-200"}`}>
                      {v === Y ? <span role="img" aria-label="Included" className="inline-flex"><Tick /></span> : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="bk-muted mt-4 text-xs">* Available once the payment gateway is activated for your outlet. Gateway charges apply, separate from the 2% commission.</p>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          <section className="bk-card !p-6">
            <h3 className="bk-h2">Which one fits?</h3>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <li><strong className="text-zinc-950 dark:text-white">Choose Starter</strong> if you mainly need to replace manual bookings and run a simple counter.</li>
              <li><strong className="text-zinc-950 dark:text-white">Choose Pro</strong> if your team earns commission, your rates change by the hour, or WhatsApp takes up your day.</li>
              <li><strong className="text-zinc-950 dark:text-white">Choose Multi-branch</strong> if you run a second outlet or are about to open one.</li>
            </ul>
          </section>
          <section className="bk-card !p-6">
            <h3 className="bk-h2">Getting started</h3>
            <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <li>Tell us your outlets, services or courts, opening hours and prices.</li>
              <li>We help you set up your booking page and staff accounts.</li>
              <li>You test it with your team, then share your booking link with customers.</li>
            </ol>
          </section>
          <section className="bk-card !p-6">
            <h3 className="bk-h2">Talk to us</h3>
            <p className="mt-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">WhatsApp support is available from 9am to 9pm, Malaysia time.</p>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">Email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a>, or call or WhatsApp <a className="bk-link whitespace-nowrap" href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer">012-510 9716</a> or <a className="bk-link whitespace-nowrap" href="https://wa.me/60176604771" target="_blank" rel="noopener noreferrer">017-660 4771</a>.</p>
          </section>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[20rem_1fr]">
          <div>
            <SectionHead eyebrow="Questions" title="Asked by venue owners" />
            <p className="bk-muted mt-4 text-sm leading-relaxed">Something else on your mind? <Link className="bk-link" href="/contact">Talk to us</Link>. WhatsApp support runs from 9am to 9pm, Malaysia time.</p>
          </div>
          <div className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-base font-bold text-zinc-950 transition-colors hover:text-blue-600 dark:text-white dark:hover:text-blue-400 [&::-webkit-details-marker]:hidden">
                  {q}
                  <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 group-open:rotate-45 dark:text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
                </summary>
                <p className="max-w-2xl pb-6 pr-10 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6 rounded-3xl bg-zinc-950 px-6 py-10 sm:px-12 sm:py-12 dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800">
          <div className="min-w-0 max-w-xl">
            <h2 className="text-balance text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Try it with your own venue for {TRIAL_DAYS} days</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">No setup fee. Cancel anytime.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/auth/register?as=business" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500">Start free trial</Link>
            <Link href="/contact" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/25 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10">Talk to us</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
