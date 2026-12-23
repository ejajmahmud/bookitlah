import { CommissionGraphic, eyebrowCls, h1Cls, h2Cls, leadCls, SectionHead, sectionCls, Tick, wrapCls, YearTimeline } from "@/components/illustrations";
import { AGREEMENT_TERMS, GROUPS, type Group, launchState } from "@/lib/launch";
import Link from "next/link";

export const metadata = { title: "Founding venue offer", description: "The Pro package free for 12 months. Pay 5% only on bookings your customers pay for online. For the first 60 venues only: 60 places for sports venues, salons and spas, gaming centres, barbershops and others." };
export const dynamic = "force-dynamic";

const GET = ["Your own online booking page and link, with live slots that cannot be sold twice", "Online payment by DuitNow QR and FPX, into your own HitPay account", "Counter POS, inventory, QR check-in and invoices by email", "Unlimited staff accounts, with commission tracking", "Peak and off-peak pricing", "WhatsApp bot, reminders and Boss on WhatsApp", "AI Assistant", "Slot filler, waitlist, win-back and packages"];

const COSTS = [["Pro subscription in year one", "RM0 (normally RM149 a month)"], ["Commission on bookings paid online", "5%, no cap"], ["Cash, walk-ins and counter sales", "Nothing"], ["A RM40 booking paid online", "RM2.00 to BookItLah"], ["Agreement", "1 year, fixed"], ["Leaving before the year ends", "RM149 for each month left, waived if BookItLah was at fault"], ["After the year", "Pro RM149 or Starter RM79 a month, with 2% capped at RM100 per outlet, or leave at no cost"]];

const JOIN = ["Create your account and set up your venue. It takes a few minutes and you do it yourself.", "Read and accept the one-year agreement on screen. A copy is emailed to you.", "Connect your HitPay account. Your booking page opens and customers can book and pay."];

export default async function Launch() {
  const s = await launchState();
  const available = s.open && s.totalLeft > 0;
  const cta = available ? (
    <Link href="/auth/register?as=business&offer=launch" className="bk-btn !px-6 !py-3">Claim a founding place</Link>
  ) : (
    <Link href="/contact" className="bk-btn !px-6 !py-3">Join the waiting list</Link>
  );
  return (
    <main>
      {/* Hero */}
      <section className="border-b border-zinc-200 dark:border-zinc-800">
        <div className={`${wrapCls} grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:gap-16`}>
          <div className="min-w-0">
            <p className={eyebrowCls}>Founding venue offer</p>
            <h1 className={`${h1Cls} mt-4`}>Pro, free for 12 months. Pay only when you earn.</h1>
            <p className={`${leadCls} mt-5 max-w-xl`}>The full Pro package with no subscription for a year, for our first 60 venues only. You pay 5% only on successful bookings your customers pay for online. Walk-ins, cash and counter sales cost you nothing.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              {cta}
              <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-950 dark:text-white">
                <span className={`h-2 w-2 rounded-full ${available ? "bg-blue-600" : "bg-zinc-400"}`} aria-hidden="true" />
                {available ? `${s.totalLeft} places open now` : s.open ? "All open places are taken for now" : "Sign-ups open soon"}
              </span>
            </div>
          </div>
          <section className="rounded-3xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">Places by venue type</h2>
            <p className="bk-muted mt-1.5 text-sm leading-relaxed">For the first 60 venues only: 15 places for each type, opened in rounds. Terms and conditions apply.</p>
            <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-700">
              {(Object.keys(GROUPS) as Group[]).map((g) => {
                const left = s.places[g].left;
                const on = s.open && left > 0;
                return (
                  <div key={g} className="flex flex-col-reverse justify-end bg-white p-4 sm:p-5 dark:bg-zinc-950">
                    <dt className="mt-2 text-sm font-bold leading-snug text-zinc-950 dark:text-white">{GROUPS[g]}<span className="bk-muted mt-0.5 block text-xs font-medium">{on ? "places open now" : s.open ? "open places taken" : "places, opening soon"}</span></dt>
                    <dd className={`text-4xl font-extrabold tabular-nums tracking-tight ${on ? "text-blue-600 dark:text-blue-400" : "text-zinc-400 dark:text-zinc-600"}`}>{left}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        </div>
      </section>

      {/* Cost */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <SectionHead eyebrow="What it costs" title="No subscription. 5% when a customer pays you online.">
          The same RM40 booking, drawn to scale, and how the founding offer compares with paying for Pro as your online bookings grow.
        </SectionHead>
        <CommissionGraphic variant="founding" className="mt-12" />
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white text-sm dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full text-left">
                <caption className="sr-only">What the founding venue offer costs</caption>
                <tbody>
                  {COSTS.map(([k, v]) => (
                    <tr key={k} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
                      <th scope="row" className="w-1/2 px-5 py-3.5 align-top font-semibold text-zinc-700 dark:text-zinc-300">{k}</th>
                      <td className="px-5 py-3.5 align-top font-bold text-zinc-950 dark:text-white">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="bk-muted mt-4 text-xs leading-relaxed">Payment gateway charges are separate and go to HitPay. DuitNow QR is usually the cheapest way for your customers to pay.</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">What you get</h3>
            <ul className="mt-5 space-y-3 text-sm leading-snug text-zinc-800 dark:text-zinc-200">
              {GET.map((x) => (
                <li key={x} className="flex items-start gap-2.5"><Tick className="mt-0.5 text-blue-600 dark:text-blue-400" />{x}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead eyebrow="The year" title="What happens, month by month">
            Nothing changes without notice. We remind you twice before the year ends, and you choose what comes next.
          </SectionHead>
          <YearTimeline className="mt-12" />
        </div>
      </section>

      {/* Agreement */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <SectionHead eyebrow="The terms" title="The agreement, in plain words">
          These are the terms you accept on screen when you join. A copy is emailed to you.
        </SectionHead>
        <dl className="mt-12 grid gap-x-12 border-t border-zinc-200 md:grid-cols-2 dark:border-zinc-800">
          {AGREEMENT_TERMS.map(([k, v]) => (
            <div key={k} className="border-b border-zinc-200 py-5 dark:border-zinc-800">
              <dt className="text-base font-bold text-zinc-950 dark:text-white">{k}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* How to join */}
      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${wrapCls} ${sectionCls}`}>
          <h2 className={h2Cls}>How to join</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-3">
            {JOIN.map((x, i) => (
              <li key={i} className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <span className="text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">0{i + 1}</span>
                <p className="mt-3 text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-100">{x}</p>
              </li>
            ))}
          </ol>
          <p className="bk-muted mt-6 max-w-3xl text-sm leading-relaxed">Taking more than about RM5,000 a month in online bookings? Paying for Pro at RM149 with 2% capped at RM100 works out cheaper, and you can move to it at any time with no exit fee. <Link className="bk-link" href="/pricing">See packages</Link>.</p>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 rounded-3xl bg-zinc-950 px-6 py-10 sm:px-12 dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800">
            <div className="min-w-0 max-w-xl">
              <p className="text-balance text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{available ? `${s.totalLeft} founding places open now` : s.open ? "All open places are taken for now" : "Sign-ups open soon"}</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{available ? "First 60 venues only. Terms and conditions apply." : "Leave your details and we will tell you when the next round opens."}</p>
            </div>
            {available ? (
              <Link href="/auth/register?as=business&offer=launch" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500">Claim a founding place</Link>
            ) : (
              <Link href="/contact" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500">Join the waiting list</Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
