import { getLang, tr } from "@/lib/i18n";
import { categoryCounts, listVenues } from "@/lib/public";
import Link from "next/link";
import { VenueCard } from "./venue-card";

export const dynamic = "force-dynamic";

const CATS = [
  { id: "sports", key: "cat_sports", img: "/images/venues/futsal.jpg" },
  { id: "barber", key: "cat_barber", img: "/images/venues/barber-2.jpg" },
  { id: "gaming", key: "cat_gaming", img: "/images/venues/gaming-2.jpg" },
  { id: "salon", key: "cat_salon", img: "/images/venues/salon-2.jpg" },
] as const;

export default async function Home() {
  const lang = await getLang();
  const t = tr(lang);
  const [venues, counts] = await Promise.all([listVenues({ limit: 6 }), categoryCounts()]);
  const catLabel = (c: string) => t((`cat_${c}` as any) in { cat_sports: 1, cat_barber: 1, cat_gaming: 1, cat_salon: 1, cat_other: 1 } ? (`cat_${c}` as any) : "cat_sports");
  return (
    <main>
      <section className="relative overflow-hidden bg-zinc-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/venues/futsal.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <h1 className="max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-6xl">{t("hero_title")}</h1>
          <p className="mt-5 max-w-xl text-base text-zinc-200 sm:text-lg">{t("hero_sub")}</p>
          <form action="/explore" className="mt-8 flex max-w-2xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-xl sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">{t("search_what")}</span>
              <input name="q" placeholder={t("search_what")} className="w-full rounded-xl px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none" />
            </label>
            <label className="flex-1 border-t border-zinc-200 sm:border-l sm:border-t-0">
              <span className="sr-only">{t("search_where")}</span>
              <input name="area" placeholder={t("search_where")} className="w-full rounded-xl px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none" />
            </label>
            <button className="bk-btn !rounded-xl !px-6 !py-3">{t("search_btn")}</button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{t("browse")}</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {CATS.map((c) => (
            <Link key={c.id} href={`/explore?category=${c.id}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-zinc-900 sm:aspect-[4/3] lg:aspect-[4/5]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-300 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 to-transparent" />
              <div className="absolute bottom-0 p-4">
                <p className="text-lg font-bold text-white">{t(c.key)}</p>
                <p className="text-xs font-medium text-zinc-200">{counts[c.id] ?? 0} {t("venues_count")}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {venues.length ? (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{t("featured")}</h2>
            <Link href="/explore" className="bk-link text-sm">{t("nav_explore")} →</Link>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <VenueCard key={v.id} v={v} labels={{ from: t("from"), book: t("book_now"), directions: t("directions"), category: catLabel(v.category) }} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{t("how_title")}</h2>
          <ol className="mt-6 grid gap-5 sm:grid-cols-3">
            {(["how_1", "how_2", "how_3"] as const).map((k, i) => (
              <li key={k} className="bk-card">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{i + 1}</span>
                <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">{t(k)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-blue-700 px-6 py-12 sm:px-12">
          <h2 className="max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-white">{t("owner_title")}</h2>
          <p className="mt-3 max-w-xl text-sm text-blue-100">Online booking page, live slots, counter POS, QR check-in and emailed invoices from RM79 a month. No setup fee.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/launch" className="inline-flex rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50">First 60 venues: Pro free for 12 months</Link>
            <Link href="/auth/register?as=business" className="inline-flex rounded-lg border border-white/50 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">{t("owner_cta")}</Link>
            <Link href="/pricing" className="inline-flex rounded-lg border border-white/50 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">{t("nav_pricing")}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
