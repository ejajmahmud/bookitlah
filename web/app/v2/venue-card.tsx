import { coverFor } from "@/lib/cover";
import { mapsUrl } from "@/lib/public";
import { rm } from "@/lib/util";
import Link from "next/link";

export function VenueCard({ v, labels }: { v: any; labels: { from: string; book: string; directions: string; category: string } }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl bk-lift border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <Link href={`/v2/v/${v.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {coverFor(v) ? <img src={coverFor(v)!} alt={v.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : null}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-zinc-900">{labels.category}</span>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-bold text-zinc-950 dark:text-white">
            <Link href={`/v2/v/${v.slug}`} className="hover:text-blue-600">{v.name}</Link>
          </h3>
          {v.rating ? (
            <span className="shrink-0 text-xs font-bold text-zinc-800 dark:text-zinc-200" aria-label={`Rated ${v.rating} out of 5`}>
              ★ {v.rating} <span className="bk-muted font-medium">({v.review_count})</span>
            </span>
          ) : null}
        </div>
        <p className="bk-muted mt-1 text-sm">{v.area || v.address}</p>
        <div className="mt-4 flex items-center justify-between gap-2 pt-1">
          <span className="text-sm text-zinc-700 dark:text-zinc-300">
            {v.from_cents != null ? (
              <>
                {labels.from} <strong className="text-zinc-950 dark:text-white">{rm(v.from_cents)}</strong>
              </>
            ) : null}
          </span>
          <span className="flex items-center gap-2">
            <a href={mapsUrl(v)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-zinc-600 hover:text-blue-600 dark:text-zinc-400">{labels.directions}</a>
            <Link href={`/v2/v/${v.slug}`} className="bk-btn bk-btn-sm">{labels.book}</Link>
          </span>
        </div>
      </div>
    </article>
  );
}
