import { COMMISSION_CAP_CENTS, COMMISSION_PCT, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { rm } from "@/lib/util";
import Link from "next/link";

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

export default function Pricing() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <header className="max-w-2xl">
        <h1 className="text-4xl font-extrabold tracking-tight text-zinc-950 sm:text-5xl dark:text-white">Three packages, sized to your business</h1>
        <p className="bk-muted mt-4 text-base">Every package includes online booking, a counter POS and emailed invoices. You move up when you need more automation or more outlets.</p>
      </header>

      <Link href="/launch" className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-blue-700 px-6 py-5 text-white hover:bg-blue-800">
        <span><span className="block text-xs font-bold uppercase tracking-widest text-blue-200">Founding venue offer</span><span className="mt-1 block text-lg font-bold">First 60 venues: Pro free for 12 months. Pay 5% only on bookings paid online.</span></span>
        <span className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-blue-700">See the offer</span>
      </Link>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {CARDS.map((c) => {
          const pro = c.id === "pro";
          return (
            <section key={c.id} className={`flex flex-col rounded-3xl border p-7 ${pro ? "border-blue-600 bg-blue-600 text-white shadow-xl" : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"}`}>
              <div className="flex items-center justify-between">
                <h2 className={`text-lg font-bold ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{PLANS[c.id].name}</h2>
                {pro ? <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-blue-700">Recommended</span> : null}
              </div>
              <p className="mt-4"><span className={`text-4xl font-extrabold ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{c.price}</span> <span className={pro ? "text-blue-100" : "bk-muted"}>{c.per}</span></p>
              <p className={`text-sm ${pro ? "text-blue-100" : "bk-muted"}`}>{c.alt}</p>
              <p className={`mt-4 text-sm ${pro ? "text-blue-50" : "text-zinc-700 dark:text-zinc-300"}`}>{PLANS[c.id].blurb}</p>
              <ul className={`mt-5 flex-1 space-y-2 text-sm ${pro ? "text-white" : "text-zinc-800 dark:text-zinc-200"}`}>
                {c.points.map((pt) => <li key={pt} className="flex gap-2"><span aria-hidden="true">✓</span><span>{pt}</span></li>)}
              </ul>
              <Link href={c.id === "multi" ? "/contact" : `/auth/register?as=business`} className={`mt-7 inline-flex justify-center rounded-lg px-4 py-2.5 text-sm font-bold ${pro ? "bg-white text-blue-700 hover:bg-blue-50" : "bg-blue-600 text-white hover:bg-blue-700"}`}>
                {c.id === "multi" ? "Get a quote" : `Start ${TRIAL_DAYS}-day free trial`}
              </Link>
            </section>
          );
        })}
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        <section className="bk-card">
          <h2 className="bk-h2">How billing works</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
            <li>Start with a {TRIAL_DAYS}-day free trial.</li>
            <li>There is no setup fee, and you can cancel anytime.</li>
            <li>Paying yearly on Starter or Pro costs the same as 10 months, so 2 months are free.</li>
          </ul>
        </section>
        <section className="bk-card">
          <h2 className="bk-h2">Commission on online bookings</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
            <li>The venue pays {COMMISSION_PCT}% of each booking that a customer pays for online.</li>
            <li>Commission is capped at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month, on every package.</li>
            <li>Walk-ins, cash and counter sales carry no commission.</li>
            <li>Payment gateway charges are separate. On a RM40 online booking, our commission is RM0.80.</li>
          </ul>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">Compare every feature</h2>
        <div className="mt-5 overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-900 dark:border-zinc-200">
                <th className="px-4 py-3 font-bold">Feature</th>
                <th className="px-4 py-3 font-bold">Starter</th>
                <th className="bg-blue-50 px-4 py-3 font-bold dark:bg-blue-950">Pro</th>
                <th className="px-4 py-3 font-bold">Multi-branch</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([f, a, b, c]) => (
                <tr key={f} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                  <th scope="row" className="px-4 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">{f}</th>
                  {[a, b, c].map((v, i) => (
                    <td key={i} className={`px-4 py-2.5 ${i === 1 ? "bg-blue-50 dark:bg-blue-950" : ""} ${v === N ? "text-zinc-400" : v === Y ? "font-bold text-blue-600 dark:text-blue-400" : "text-zinc-800 dark:text-zinc-200"}`}>
                    {v === Y ? <span aria-label="Included">✓</span> : v}
                  </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="bk-muted mt-3 text-xs">* Available once the payment gateway is activated for your outlet. Gateway charges apply, separate from the 2% commission.</p>
      </section>

      <div className="mt-12 grid gap-5 md:grid-cols-3">
        <section className="bk-card">
          <h2 className="bk-h2">Which one fits?</h2>
          <ul className="mt-3 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
            <li><strong>Choose Starter</strong> if you mainly need to replace manual bookings and run a simple counter.</li>
            <li><strong>Choose Pro</strong> if your team earns commission, your rates change by the hour, or WhatsApp takes up your day.</li>
            <li><strong>Choose Multi-branch</strong> if you run a second outlet or are about to open one.</li>
          </ul>
        </section>
        <section className="bk-card">
          <h2 className="bk-h2">Getting started</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
            <li>Tell us your outlets, services or courts, opening hours and prices.</li>
            <li>We help you set up your booking page and staff accounts.</li>
            <li>You test it with your team, then share your booking link with customers.</li>
          </ol>
        </section>
        <section className="bk-card">
          <h2 className="bk-h2">Talk to us</h2>
          <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">WhatsApp support is available from 9am to 9pm, Malaysia time.</p>
          <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">Email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a>, or call or WhatsApp <a className="bk-link" href="tel:+60125109716">012-510 9716</a> or <a className="bk-link" href="tel:+60176604771">017-660 4771</a>.</p>
        </section>
      </div>
    </main>
  );
}
