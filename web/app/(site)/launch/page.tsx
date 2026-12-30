import { CommissionGraphic, YearTimeline } from "@/components/illustrations";
import { soon } from "@/lib/live";
import { Reveal } from "@/components/reveal";
import { AGREEMENT_TERMS, GROUPS, type Group, launchState } from "@/lib/launch";
import Link from "next/link";
import { Check, h1, h2, h3, lead, wrap } from "../kit";

export const metadata = { title: "Founding venue offer", description: "The Pro package free for 12 months. Pay 5% only on bookings your customers pay for online. For the first 60 venues only: 60 places for sports venues, salons and spas, gaming centres, barbershops and others." };
export const dynamic = "force-dynamic";

const GET = ["Your own online booking page and link, with live slots that cannot be sold twice", "Online payment by DuitNow QR and FPX, into your own HitPay account", "Counter POS, inventory, QR check-in and invoices by email", "Unlimited staff accounts, with commission tracking", "Peak and off-peak pricing", "WhatsApp bot, reminders and Boss on WhatsApp", "AI Assistant", "Slot filler, waitlist, win-back and packages"];

const COSTS = [["Pro subscription in year one", "RM0 (normally RM149 a month)"], ["Commission on bookings paid online", "5%, no cap"], ["Cash, walk-ins and counter sales", "Nothing"], ["A RM40 booking paid online", "RM2.00 to BookItLah"], ["Agreement", "1 year, fixed"], ["Leaving before the year ends", "RM149 for each month left, waived if BookItLah was at fault"], ["After the year", "Pro RM149 or Starter RM79 a month, with 2% capped at RM100 per outlet, or leave at no cost"]];

const JOIN = ["Create your account and set up your venue. It takes a few minutes and you do it yourself.", "Read and accept the one-year agreement on screen. A copy is emailed to you.", "Connect your HitPay account. Your booking page opens and customers can book and pay."];

export default async function Launch() {
  const s = await launchState();
  const available = s.open && s.totalLeft > 0;
  const status = available ? `${s.totalLeft} places open now` : s.open ? "All open places are taken for now" : "Sign-ups open soon";
  const cta = available ? (
    <Link href="/auth/register?as=business&offer=launch" className="v2-btn">Claim a founding place</Link>
  ) : (
    <Link href="/contact" className="v2-btn">Join the waiting list</Link>
  );
  return (
    <main>
      {/* Hero */}
      <section className="px-3 pt-4 sm:px-5 sm:pt-5">
        <div className="v2-stage mx-auto max-w-[84rem]">
          <div className={`${wrap} grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-20`}>
            <div className="min-w-0">
              <p className="v2-tag">Founding venue offer</p>
              <h1 className={`${h1} mt-5`}>Pro, free for 12 months. Pay only when you earn.</h1>
              <p className={`${lead} mt-5 max-w-xl`}>The full Pro package with no subscription for a year, for our first 60 venues only. You pay 5% only on successful bookings your customers pay for online. Walk-ins, cash and counter sales cost you nothing.</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
                {cta}
                <span className="inline-flex items-center gap-2 text-sm font-bold">
                  <span className={`h-2.5 w-2.5 rounded-full ${available ? "bg-emerald-500" : "bg-zinc-400"}`} aria-hidden="true" />
                  {status}
                </span>
              </div>
            </div>
            <section className="v2-glass rounded-[30px] p-5 sm:p-7">
              <h2 className="text-lg font-extrabold tracking-tight">Places by venue type</h2>
              <p className="v2-sub mt-1.5 text-sm leading-relaxed">For the first 60 venues only: 15 places for each type, opened in rounds. Terms and conditions apply.</p>
              <dl className="mt-5 grid grid-cols-2 gap-2.5">
                {(Object.keys(GROUPS) as Group[]).map((g) => {
                  const left = s.places[g].left;
                  const on = s.open && left > 0;
                  return (
                    <div key={g} className="flex flex-col-reverse justify-end rounded-[22px] bg-[var(--v2-card)] p-4 shadow-[0_0_0_1px_var(--v2-line)] sm:p-5">
                      <dt className="mt-2 text-sm font-bold leading-snug">{GROUPS[g]}<span className="v2-sub mt-0.5 block text-xs font-medium">{on ? "places open now" : s.open ? "open places taken" : "places, opening soon"}</span></dt>
                      <dd className={`text-[2.6rem] font-extrabold leading-none tabular-nums tracking-tight ${on ? "text-blue-600 dark:text-blue-400" : "text-zinc-400 dark:text-zinc-600"}`}>{left}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          </div>
        </div>
      </section>

      {/* Cost */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>No subscription. 5% when a customer pays you online.</h2>
          <p className={`${lead} mt-4`}>The same RM40 booking, drawn to scale, and how the founding offer compares with paying for Pro as your online bookings grow.</p>
        </Reveal>
        <div className="v2-art mt-10"><CommissionGraphic variant="founding" /></div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:gap-5">
          <div className="v2-card p-6 sm:p-8">
            <h3 className={h3}>What it costs</h3>
            <table className="mt-3 w-full text-left text-[0.95rem]">
              <caption className="sr-only">What the founding venue offer costs</caption>
              <tbody className="v2-list">
                {COSTS.map(([k, v]) => (
                  <tr key={k} className="grid gap-x-6 gap-y-0.5 py-3.5 sm:grid-cols-2">
                    <th scope="row" className="v2-sub font-semibold">{k}</th>
                    <td className="font-extrabold">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="v2-sub mt-4 text-xs leading-relaxed">Payment gateway charges are separate and go to HitPay. DuitNow QR is usually the cheapest way for your customers to pay.</p>
          </div>
          <div className="v2-ink-card p-6 sm:p-8">
            <h3 className={h3}>What you get</h3>
            <ul className="mt-5 space-y-3.5 text-[0.95rem] font-medium leading-snug">
              {GET.map((x) => <li key={x} className="flex gap-2.5"><Check className="text-blue-400" />{soon(x)}</li>)}
            </ul>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>What happens, month by month</h2>
          <p className={`${lead} mt-4`}>Nothing changes without notice. We remind you twice before the year ends, and you choose what comes next.</p>
        </Reveal>
        <div className="v2-card mt-10 p-6 sm:p-10"><YearTimeline /></div>
      </section>

      {/* Agreement */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>The agreement, in plain words</h2>
          <p className={`${lead} mt-4`}>These are the terms you accept on screen when you join. A copy is emailed to you.</p>
        </Reveal>
        <dl className="mt-10 grid gap-4 md:grid-cols-2 lg:gap-5">
          {AGREEMENT_TERMS.map(([k, v]) => (
            <div key={k} className="v2-card p-6">
              <dt className="text-base font-extrabold tracking-tight">{k}</dt>
              <dd className="v2-sub mt-1.5 text-sm leading-relaxed">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How to join */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <h2 className={h2}>How to join</h2>
        <ol className="mt-9 grid gap-4 sm:grid-cols-3 lg:gap-5">
          {JOIN.map((x, i) => (
            <li key={i} className="v2-card p-6 sm:p-7">
              <span className="v2-num">{i + 1}</span>
              <p className="mt-4 text-base font-bold leading-snug">{x}</p>
            </li>
          ))}
        </ol>
        <p className="v2-sub mt-6 max-w-3xl text-sm leading-relaxed">Taking more than about RM5,000 a month in online bookings? Paying for Pro at RM149 with 2% capped at RM100 works out cheaper, and you can move to it at any time with no exit fee. <Link className="v2-link" href="/pricing">See packages</Link>.</p>
      </section>

      <section className="px-3 py-16 sm:px-5 sm:py-24">
        <div className="v2-ink-card mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-10 gap-y-6 !rounded-[30px] px-6 py-12 sm:!rounded-[40px] sm:px-14 sm:py-16">
          <div className="min-w-0 max-w-xl">
            <p className="text-balance text-[2rem] font-extrabold leading-[1.08] tracking-tight sm:text-5xl">{available ? `${s.totalLeft} founding places open now` : status}</p>
            <p className="mt-4 text-base leading-relaxed text-zinc-300">{available ? "First 60 venues only. Terms and conditions apply." : "Leave your details and we will tell you when the next round opens."}</p>
          </div>
          {cta}
        </div>
      </section>
    </main>
  );
}
