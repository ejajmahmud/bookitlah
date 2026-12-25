import { type Search, sp } from "@/lib/form";
import { getLang, tr } from "@/lib/i18n";
import { areas, listVenues } from "@/lib/public";
import Link from "next/link";
import { h1, lead, VenueTile, wrap } from "../kit";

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
  const filtered = Boolean(p.q || p.area || p.category);
  return (
    <main className={`${wrap} pb-6 pt-10 sm:pt-14`}>
      <h1 className={h1}>{t("nav_explore")}</h1>
      <p className={`${lead} mt-3 max-w-xl`}>Live times and prices. Pick a slot and it is yours.</p>

      <form action="/v2/explore" className="v2-card mt-7 grid gap-2 p-2.5 sm:grid-cols-[1.2fr_1fr_auto_auto] sm:rounded-full sm:p-2">
        {p.category ? <input type="hidden" name="category" value={p.category} /> : null}
        <input name="q" defaultValue={p.q} placeholder={t("search_what")} aria-label={t("search_what")} className="bk-input sm:!rounded-full" />
        <input name="area" defaultValue={p.area} placeholder={t("search_where")} aria-label={t("search_where")} list="areas" className="bk-input sm:!rounded-full" />
        <datalist id="areas">{areaList.map((a) => <option key={a} value={a} />)}</datalist>
        <select name="sort" defaultValue={p.sort ?? ""} aria-label="Sort" className="bk-input sm:!w-auto sm:!rounded-full">
          <option value="">Most reviewed</option>
          <option value="rating">Top rated</option>
          <option value="price">Lowest price</option>
        </select>
        <button className="v2-btn">{t("search_btn")}</button>
      </form>

      <div className="v2-chips mt-5" role="group" aria-label="Venue type">
        <Link href={link({ category: "" })} aria-current={!p.category} className="v2-pill">{t("all")}</Link>
        {CATS.map((c) => (
          <Link key={c} href={link({ category: c })} aria-current={p.category === c} className="v2-pill">{t(`cat_${c}`)}</Link>
        ))}
      </div>

      <p className="v2-sub mt-7 text-sm font-semibold">{venues.length} {t("venues_count")}</p>
      {venues.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {venues.map((v) => (
            <VenueTile key={v.id} v={v} category={t(`cat_${v.category}` as any)} from={t("from")} />
          ))}
        </div>
      ) : (
        <div className="v2-card mt-4 px-6 py-16 text-center">
          <p className="text-xl font-extrabold tracking-tight">{t("no_results")}</p>
          <p className="v2-sub mx-auto mt-2 max-w-md text-sm leading-relaxed">Try a different area or venue type. If you run a venue, you can list it here yourself.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {filtered ? <Link href="/v2/explore" className="v2-btn-soft">Clear filters</Link> : null}
            <Link href="/auth/register?as=business" className="v2-btn">List your venue</Link>
          </div>
        </div>
      )}
    </main>
  );
}
