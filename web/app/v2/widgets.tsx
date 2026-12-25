"use client";

import Link from "next/link";
import { useState } from "react";

export interface DemoDay { dow: string; num: number; weekend: boolean }

const TIMES = ["10:00", "10:30", "11:00", "11:30", "12:00", "12:30"];
const TAKEN = "11:00";

/** The customer's booking screen, working: pick a day, a time and a group size and the total follows. */
export function BookingDemo({ days, href, weekday, weekend }: { days: DemoDay[]; href: string; weekday: number; weekend: number }) {
  const [day, setDay] = useState(0);
  const [time, setTime] = useState("10:30");
  const [pax, setPax] = useState(6);
  const unit = days[day]?.weekend ? weekend : weekday;
  return (
    <div className="flex h-full flex-col text-left">
      <div className="relative h-[27%] shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/venues/hurdis/about-img1.jpg" alt="Inside Hurdis LaserTag Arena" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/10" />
        <div className="absolute inset-x-3 bottom-2.5 text-white">
          <p className="text-[13px] font-extrabold leading-tight">Hurdis LaserTag Arena</p>
          <p className="text-[10px] font-medium text-white/80">Paradigm Mall, Petaling Jaya</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 px-3 pb-5 pt-3">
        <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2 shadow-[0_0_0_1px_rgb(9_9_11/0.06)]">
          <div>
            <p className="text-[11px] font-extrabold">Double Game Adventure</p>
            <p className="text-[10px] text-zinc-500">30 min, RM{unit} per person</p>
          </div>
          <span className="rounded-full bg-blue-600/10 px-2 py-0.5 text-[10px] font-bold text-blue-700">{days[day]?.weekend ? "Weekend" : "Weekday"}</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Day">
          {days.map((d, k) => (
            <button key={d.num} type="button" aria-pressed={day === k} onClick={() => setDay(k)} className="v2-chip flex !min-h-[46px] flex-col items-center justify-center leading-none">
              <span className="text-[9px] font-semibold opacity-70">{d.dow}</span>
              <span className="mt-1 text-[13px]">{d.num}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Time">
          {TIMES.map((x) => (
            <button key={x} type="button" disabled={x === TAKEN} aria-pressed={time === x} onClick={() => setTime(x)} className="v2-chip">{x}</button>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-1.5 shadow-[0_0_0_1px_rgb(9_9_11/0.06)]">
          <span className="text-[11px] font-bold">People</span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Fewer people" onClick={() => setPax((n) => Math.max(2, n - 1))} className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-sm font-bold">-</button>
            <span className="w-5 text-center text-[13px] font-extrabold tabular-nums" aria-live="polite">{pax}</span>
            <button type="button" aria-label="More people" onClick={() => setPax((n) => Math.min(16, n + 1))} className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-sm font-bold">+</button>
          </span>
        </div>
        <Link href={href} className="mt-auto flex min-h-[42px] items-center justify-between rounded-full bg-blue-600 px-4 text-[12px] font-extrabold text-white shadow-[0_10px_20px_-10px_rgb(37_99_235/0.9)]">
          <span>Book {time}</span>
          <span className="tabular-nums">RM{unit * pax}</span>
        </Link>
      </div>
    </div>
  );
}

export interface PlanCard { id: string; name: string; monthly: string; yearly: string | null; blurb: string; points: string[]; href: string; cta: string; featured: boolean }

/** Packages with a monthly or yearly switch. */
export function PlanSwitch({ plans }: { plans: PlanCard[] }) {
  const [yearly, setYearly] = useState(false);
  return (
    <>
      <div className="v2-seg mt-8" role="group" aria-label="Billing period">
        <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
        <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly, 2 months free</button>
      </div>
      <div className="mt-8 grid items-stretch gap-4 lg:grid-cols-3 lg:gap-5">
        {plans.map((p) => {
          const showYear = yearly && p.yearly;
          return (
            <article key={p.id} className={`flex flex-col p-6 text-left sm:p-8 ${p.featured ? "v2-ink-card" : "v2-card"}`}>
              <div className="flex min-h-7 items-center justify-between gap-3">
                <h3 className="text-lg font-extrabold tracking-tight">{p.name}</h3>
                {p.featured ? <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold leading-none text-blue-700">Most venues pick this</span> : null}
              </div>
              <p className="mt-5 flex items-baseline gap-2">
                {!showYear && p.monthly.startsWith("From ") ? <span className="v2-sub text-sm font-medium">from</span> : null}
                <span className="text-5xl font-extrabold tracking-tight tabular-nums">{showYear ? p.yearly : p.monthly.replace(/^From /, "")}</span>
                <span className={`text-sm font-medium ${p.featured ? "text-zinc-300" : "v2-sub"}`}>{showYear ? "a year" : "a month"}</span>
              </p>
              <p className={`mt-3 text-sm leading-relaxed ${p.featured ? "text-zinc-300" : "v2-sub"}`}>{p.blurb}</p>
              <ul className="mt-6 flex-1 space-y-3 text-sm font-medium">
                {p.points.map((x) => (
                  <li key={x} className="flex items-start gap-2.5">
                    <svg viewBox="0 0 20 20" width="18" height="18" className={`mt-0.5 shrink-0 ${p.featured ? "text-blue-400" : "text-blue-600"}`} aria-hidden="true"><circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.16" /><path d="m6 10.4 2.6 2.6L14 7.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
              <Link href={p.href} className={`mt-8 w-full ${p.featured ? "v2-btn" : "v2-btn-soft"}`}>{p.cta}</Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
