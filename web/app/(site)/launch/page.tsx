import { AGREEMENT_TERMS, GROUPS, type Group, launchState } from "@/lib/launch";
import Link from "next/link";

export const metadata = { title: "Founding venue offer", description: "The Pro package free for 12 months. Pay 5% only on bookings your customers pay for online. For the first 60 venues only: 60 places for sports venues, salons and spas, gaming centres, barbershops and others." };
export const dynamic = "force-dynamic";

export default async function Launch() {
  const s = await launchState();
  const available = s.open && s.totalLeft > 0;
  return (
    <main>
      <section className="bg-blue-700">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-200">Founding venue offer</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl">Pro, free for 12 months. Pay only when you earn.</h1>
          <p className="mt-5 max-w-2xl text-lg text-blue-100">The full Pro package with no subscription for a year, for our first 60 venues only. You pay 5% only on successful bookings your customers pay for online. Walk-ins, cash and counter sales cost you nothing.</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {available ? (
              <Link href="/auth/register?as=business&offer=launch" className="inline-flex rounded-lg bg-white px-6 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50">Claim a founding place</Link>
            ) : (
              <Link href="/contact" className="inline-flex rounded-lg bg-white px-6 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50">Join the waiting list</Link>
            )}
            <span className="text-sm font-semibold text-white">{available ? `${s.totalLeft} places open now` : "All open places are taken for now"}</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">Places by venue type</h2>
        <p className="bk-muted mt-1 text-sm">For the first 60 venues only: 15 places for each type, opened in rounds. Terms and conditions apply.</p>
        <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(Object.keys(GROUPS) as Group[]).map((g) => (
            <div key={g} className="bk-card">
              <p className="font-bold text-zinc-950 dark:text-white">{GROUPS[g]}</p>
              <p className="mt-2 text-3xl font-extrabold text-blue-600 dark:text-blue-400">{s.open ? s.places[g].left : 0}</p>
              <p className="bk-muted text-xs">{s.open && s.places[g].left > 0 ? "places open now" : "open places taken"}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">What you get</h2>
            <ul className="mt-4 space-y-2 text-sm text-zinc-800 dark:text-zinc-200">
              {["Your own online booking page and link, with live slots that cannot be sold twice", "Online payment by DuitNow QR and FPX, into your own HitPay account", "Counter POS, inventory, QR check-in and invoices by email", "Unlimited staff accounts, with commission tracking", "Peak and off-peak pricing", "WhatsApp bot, reminders and Boss on WhatsApp", "AI Assistant", "Slot filler, waitlist, win-back and packages"].map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="font-bold text-blue-600">✓</span>{x}</li>)}
            </ul>
            <h2 className="mt-8 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">What it costs</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-200 bg-white text-sm dark:border-zinc-800 dark:bg-zinc-950">
              <table className="w-full text-left">
                <tbody>
                  {[["Pro subscription in year one", "RM0 (normally RM149 a month)"], ["Commission on bookings paid online", "5%, no cap"], ["Cash, walk-ins and counter sales", "Nothing"], ["A RM40 booking paid online", "RM2.00 to BookItLah"], ["Agreement", "1 year, fixed"], ["Leaving before the year ends", "RM149 for each month left, waived if BookItLah was at fault"], ["After the year", "Pro RM149 or Starter RM79 a month, with 2% capped at RM100 per outlet, or leave at no cost"]].map(([k, v]) => (
                    <tr key={k} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"><th scope="row" className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">{k}</th><td className="px-4 py-3 font-bold text-zinc-950 dark:text-white">{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="bk-muted mt-3 text-xs">Payment gateway charges are separate and go to HitPay. DuitNow QR is usually the cheapest way for your customers to pay.</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">The agreement, in plain words</h2>
            <dl className="mt-4 space-y-3 text-sm">
              {AGREEMENT_TERMS.map(([k, v]) => (
                <div key={k} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"><dt className="font-bold text-zinc-950 dark:text-white">{k}</dt><dd className="mt-1 text-zinc-700 dark:text-zinc-300">{v}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">How to join</h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          {["Create your account and set up your venue. It takes a few minutes and you do it yourself.", "Read and accept the one-year agreement on screen. A copy is emailed to you.", "Connect your HitPay account. Your booking page opens and customers can book and pay."].map((x, i) => (
            <li key={i} className="bk-card"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{i + 1}</span><p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">{x}</p></li>
          ))}
        </ol>
        <p className="bk-muted mt-6 text-sm">Taking more than about RM5,000 a month in online bookings? Paying for Pro at RM149 with 2% capped at RM100 works out cheaper, and you can move to it at any time with no exit fee. <Link className="bk-link" href="/pricing">See packages</Link>.</p>
      </section>
    </main>
  );
}
