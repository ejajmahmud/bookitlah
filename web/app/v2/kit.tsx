import { coverFor } from "@/lib/cover";
import { rm } from "@/lib/util";
import Link from "next/link";
import type { ReactNode } from "react";

export const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
export const h1 = "text-balance text-[2.4rem] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-6xl";
export const h2 = "text-balance text-[2rem] font-extrabold leading-[1.08] tracking-tight sm:text-5xl";
export const h3 = "text-xl font-extrabold tracking-tight sm:text-2xl";
export const lead = "v2-sub text-pretty text-base leading-relaxed sm:text-lg";

export const CAT_LABEL: Record<string, string> = { sports: "Sports", barber: "Barbershop", gaming: "Gaming", salon: "Salon", other: "Venue" };

export function Check({ className = "text-blue-600 dark:text-blue-400" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" className={`mt-0.5 shrink-0 ${className}`} aria-hidden="true">
      <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.16" />
      <path d="m6 10.4 2.6 2.6L14 7.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Chevron() {
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>;
}

/** A venue as a card: photo, name, area and the starting price. */
export function VenueTile({ v, category, from = "from" }: { v: any; category?: string; from?: string }) {
  return (
    <Link href={`/v2/v/${v.slug}`} className="v2-card v2-lift group block overflow-hidden p-2.5">
      <span className="relative block aspect-[16/11] overflow-hidden rounded-[20px] bg-zinc-200 dark:bg-zinc-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {coverFor(v) ? <img src={coverFor(v)!} alt={v.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /> : null}
        <span className="v2-glass-dark absolute left-2.5 top-2.5 rounded-full px-3 py-1.5 text-xs font-bold">{category ?? CAT_LABEL[v.category] ?? "Venue"}</span>
        {v.rating ? <span className="v2-glass-dark absolute right-2.5 top-2.5 rounded-full px-3 py-1.5 text-xs font-bold" aria-label={`Rated ${v.rating} out of 5 from ${v.review_count} reviews`}>★ {v.rating}</span> : null}
      </span>
      <span className="flex items-end justify-between gap-3 px-3 pb-3 pt-4">
        <span className="min-w-0">
          <span className="block truncate text-lg font-extrabold tracking-tight">{v.name}</span>
          <span className="v2-sub block truncate text-sm">{v.area || v.address}</span>
        </span>
        {v.from_cents != null ? (
          <span className="shrink-0 text-right">
            <span className="v2-sub block text-[11px] font-semibold">{from}</span>
            <span className="block text-base font-extrabold tabular-nums">{rm(v.from_cents)}</span>
          </span>
        ) : null}
      </span>
    </Link>
  );
}

/** The closing panel: a photo with one line and the next step. */
export function Closing({ title, text, img = "/images/venues/badminton.jpg", children }: { title: string; text: string; img?: string; children: ReactNode }) {
  return (
    <section className="px-3 py-16 sm:px-5 sm:py-24">
      <div className="relative mx-auto max-w-[84rem] overflow-hidden rounded-[30px] bg-zinc-950 sm:rounded-[40px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/20" />
        <div className={`${wrap} relative py-14 sm:py-20`}>
          <h2 className="max-w-2xl text-balance text-[2.1rem] font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl">{title}</h2>
          <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-zinc-300 sm:text-lg">{text}</p>
          <div className="mt-8 flex flex-wrap gap-3">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function Faq({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="v2-card v2-faq v2-list px-6 sm:px-8">
      {items.map(([q, a]) => (
        <details key={q}>
          <summary>{q}<span className="v2-plus" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg></span></summary>
          <p className="v2-sub max-w-2xl pb-6 pr-8 text-[0.95rem] leading-relaxed">{a}</p>
        </details>
      ))}
    </div>
  );
}
