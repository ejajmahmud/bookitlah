import { type Search, sp } from "@/lib/form";
import { getLang, tr } from "@/lib/i18n";
import { areas, listVenues } from "@/lib/public";
import Link from "next/link";
import { VenueCard } from "../venue-card";

export const metadata = { title: "Explore venues" };
export const dynamic = "force-dynamic";

const CATS = ["sports", "barber", "gaming", "salon", "other"] as const;

export default async function Explore({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const lang = await getLang();
  const t = tr(lang);
  const [venues, areaList] = await Promise.all([listVenues({ q: p.q, category: p.category, area: p.area, sort: p.sort, limit: 48 }), areas()]);
  const link = (over: Record<string, string>) => {
    const u = new URLSearchParams({ ...(p.q ? { q: p.q } : {}), ...(p.area ? { area: p.area } : {}), ...(p.category ? { category: p.category } : {}), ...(p.sort ? { sort: p.sort } : {}), ...over });
    for (const [k, v] of [...u.entries()]) if (!v) u.delete(k);
    return `/v2/explore${u.toString() ? `?${u}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-xs font-semibold ${active ? "border-blue-600 bg-blue-600 text-white" : "border-zinc-300 text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300"}`;
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="bk-h1">{t("nav_explore")}</h1>
      <form action="/v2/explore" className="mt-5 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
        {p.category ? <input type="hidden" name="category" value={p.category} /> : null}
        <input name="q" defaultValue={p.q} placeholder={t("search_what")} aria-label={t("search_what")} className="bk-input" />
        <input name="area" defaultValue={p.area} placeholder={t("search_where")} aria-label={t("search_where")} list="areas" className="bk-input" />
        <datalist id="areas">{areaList.map((a) => <option key={a} value={a} />)}</datalist>
        <select name="sort" defaultValue={p.sort ?? ""} aria-label="Sort" className="bk-input">
          <option value="">Most reviewed</option>
          <option value="rating">Top rated</option>
          <option value="price">Lowest price</option>
        </select>
        <button className="bk-btn">{t("search_btn")}</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={link({ category: "" })} className={chip(!p.category)}>{t("all")}</Link>
        {CATS.map((c) => (
          <Link key={c} href={link({ category: c })} className={chip(p.category === c)}>{t(`cat_${c}`)}</Link>
        ))}
      </div>
      <p className="bk-muted mt-5 text-sm">{venues.length} {t("venues_count")}</p>
      {venues.length ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => (
            <VenueCard key={v.id} v={v} labels={{ from: t("from"), book: t("book_now"), directions: t("directions"), category: t(`cat_${v.category}` as any) }} />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-dashed border-zinc-300 px-6 py-14 text-center dark:border-zinc-700">
          <p className="font-semibold text-zinc-900 dark:text-white">{t("no_results")}</p>
          <p className="bk-muted mt-1 text-sm">
            <Link className="bk-link" href="/v2/explore">Clear filters</Link> or <Link className="bk-link" href="/auth/register?as=business">list your venue</Link>.
          </p>
        </div>
      )}
    </main>
  );
}
