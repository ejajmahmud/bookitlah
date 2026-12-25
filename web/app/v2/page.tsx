import { coverFor } from "@/lib/cover";
import { CalendarMock, PosMock } from "@/components/illustrations";
import { Reveal } from "@/components/reveal";
import { soon } from "@/lib/live";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { categoryCounts, listVenues } from "@/lib/public";
import { rm } from "@/lib/util";
import Link from "next/link";
import QRCode from "qrcode";
import { BookingDemo, type DemoDay, type PlanCard, PlanSwitch } from "./widgets";

export const dynamic = "force-dynamic";

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const h2 = "text-balance text-[2rem] font-extrabold leading-[1.08] tracking-tight sm:text-5xl";
const lead = "v2-sub text-pretty text-base leading-relaxed sm:text-lg";

const TYPES = [
  { id: "sports", name: "Sports venues", img: "/images/venues/futsal.jpg", alt: "A futsal court under lights", line: "Futsal, badminton and pickleball, by the hour." },
  { id: "barber", name: "Barbershops", img: "/images/venues/barber-1.jpg", alt: "A barbershop with a row of chairs", line: "A chair and a barber, by the cut." },
  { id: "gaming", name: "Gaming and laser tag", img: "/images/venues/hurdis/about-img1.jpg", alt: "Glowing barriers inside a laser tag arena", line: "Stations and sessions, by the group." },
  { id: "salon", name: "Salons and spas", img: "/images/venues/salon-2.jpg", alt: "A salon with styling stations", line: "Stylists and rooms, by the appointment." },
] as const;

const CAT_LABEL: Record<string, string> = { sports: "Sports", barber: "Barbershop", gaming: "Gaming", salon: "Salon", other: "Venue" };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The next five days in Malaysia time, for the booking screen in the hero. */
function nextDays(): DemoDay[] {
  const now = new Date(Date.now() + 8 * 3600_000);
  return Array.from({ length: 5 }, (_, k) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + k));
    const w = d.getUTCDay();
    return { dow: DOW[w], num: d.getUTCDate(), weekend: w === 0 || w === 5 || w === 6 };
  });
}

function StatusBar({ light = false }: { light?: boolean }) {
  return (
    <div className={`absolute inset-x-0 top-0 z-[4] flex h-10 items-center justify-between px-6 text-[11px] font-bold ${light ? "text-white" : "text-zinc-950"}`} aria-hidden="true">
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <svg viewBox="0 0 18 12" width="15" height="10" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2.5" width="3" height="9.5" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg viewBox="0 0 26 12" width="22" height="10" fill="none" stroke="currentColor"><rect x="0.6" y="0.6" width="21.8" height="10.8" rx="3.2" opacity="0.5" /><rect x="2.2" y="2.2" width="16" height="7.6" rx="1.8" fill="currentColor" stroke="none" /><path d="M24.4 4v4" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" /></svg>
      </span>
    </div>
  );
}

/** The owner's day on a phone. Figures are an example. */
function OwnerScreen() {
  const rows: [string, string, string][] = [
    ["10:30", "LaserTag Arena", "6 people, paid online"],
    ["11:00", "LaserTag Arena", "4 people, pay at counter"],
    ["12:30", "LaserTag Arena", "10 people, paid online"],
    ["14:00", "LaserTag Arena", "8 people, deposit paid"],
  ];
  return (
    <div className="flex h-full flex-col px-3.5 pb-5 pt-12">
      <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">Saturday</p>
      <p className="text-[22px] font-extrabold leading-tight tracking-tight">Today</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-[18px] bg-white p-3 shadow-[0_0_0_1px_rgb(9_9_11/0.06)]">
          <p className="text-[10px] font-semibold text-zinc-500">Bookings</p>
          <p className="mt-1 text-[17px] font-extrabold leading-none tabular-nums">18</p>
          <p className="mt-1.5 text-[9px] font-bold text-emerald-600">6 slots still open</p>
        </div>
        <div className="rounded-[18px] bg-blue-600 p-3 text-white">
          <p className="text-[10px] font-semibold text-blue-100">Collected</p>
          <p className="mt-1 text-[15px] font-extrabold leading-none tabular-nums">RM1,240</p>
          <p className="mt-1.5 text-[9px] font-bold text-blue-100">Online and counter</p>
        </div>
      </div>
      <p className="mt-4 text-[11px] font-extrabold">Next up</p>
      <ul className="mt-1.5 divide-y divide-zinc-100 rounded-[18px] bg-white shadow-[0_0_0_1px_rgb(9_9_11/0.06)]">
        {rows.map(([time, what, note]) => (
          <li key={time} className="flex items-center gap-2.5 px-3 py-2">
            <span className="w-9 text-[11px] font-extrabold tabular-nums text-blue-600">{time}</span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-bold">{what}</span>
              <span className="block truncate text-[9px] text-zinc-500">{note}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const NOTES: [string, string, string][] = [
  ["New booking", "Sat 10:30 am, 6 people. Paid by DuitNow QR.", "now"],
  ["Slot locked", "10:30 am is off the booking page for everyone else.", "now"],
  ["Ticket sent", "QR ticket and receipt emailed to the customer.", "1m"],
];

const STEPS: [string, string][] = [
  ["Share your booking link", "Put it in your Instagram bio, your Google listing or a QR poster at the counter."],
  ["Customers pick a slot and pay", "They see live times, choose one and pay by DuitNow QR or FPX. The slot locks at once."],
  ["Scan them in at the door", "Every booking carries a QR ticket. Staff scan it from any phone and the day keeps moving."],
];

export default async function V2Home() {
  const [venues, counts] = await Promise.all([listVenues({ limit: 6 }), categoryCounts()]);
  const hurdis = venues.find((v) => v.slug === "hurdis-lasertag-paradigm");
  const demoHref = hurdis ? `/v2/v/${hurdis.slug}` : "/v2/explore";
  const qr = await QRCode.toString("https://www.bookitlah.my/explore", { type: "svg", margin: 0, color: { dark: "#09090b", light: "#ffffff" } });

  const plans: PlanCard[] = [
    { id: "starter", name: PLANS.starter.name, monthly: "RM79", yearly: "RM790", blurb: "One small outlet with up to 5 staff.", points: ["Online booking page", "Counter POS and inventory", "QR check-in and invoices", "Up to 5 staff accounts"], href: "/auth/register?as=business", cta: `Start ${TRIAL_DAYS}-day free trial`, featured: false },
    { id: "pro", name: PLANS.pro.name, monthly: "RM149", yearly: "RM1,490", blurb: "One busy outlet that wants automation.", points: ["Everything in Starter", "Unlimited staff accounts", "Peak pricing and staff commissions", "AI Assistant", "WhatsApp bot and reminders"].map(soon), href: "/auth/register?as=business", cta: `Start ${TRIAL_DAYS}-day free trial`, featured: true },
    { id: "multi", name: PLANS.multi.name, monthly: "From RM299", yearly: null, blurb: "Two or more outlets, seen together.", points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager"], href: "/contact", cta: "Get a quote", featured: false },
  ];

  return (
    <main>
      {/* Hero */}
      <section className="px-3 pt-4 sm:px-5 sm:pt-5">
        <div className="v2-stage mx-auto max-w-[84rem]">
          <div className={`${wrap} grid items-center gap-10 pb-0 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-6 lg:pb-0 lg:pt-20`}>
            <div className="min-w-0 pb-2 text-center lg:pb-24 lg:text-left">
              <Link href="/v2/launch" className="v2-glass inline-flex min-h-9 items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 text-xs font-bold sm:text-sm">
                <span className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-extrabold leading-none text-white">First 60 venues</span>
                Pro free for 12 months
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
              </Link>
              <h1 className="mt-6 text-balance text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[4.4rem]">
                Every slot booked, paid and <span className="text-blue-600 dark:text-blue-400">locked.</span>
              </h1>
              <p className={`${lead} mx-auto mt-5 max-w-xl lg:mx-0`}>
                BookItLah gives your venue a booking page with live times, online payment and a counter POS. Customers book themselves, and nobody gets the same slot twice.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
                <Link href="/auth/register?as=business" className="v2-btn">Start free trial</Link>
                <Link href="/v2/explore" className="v2-btn-white shadow-[0_0_0_1px_rgb(9_9_11/0.08)]">Book a slot</Link>
              </div>
              <dl className="mx-auto mt-10 grid max-w-md grid-cols-3 gap-3 text-left lg:mx-0">
                {[["RM79", "a month to start"], [`${TRIAL_DAYS} days`, "free on every package"], ["2%", "on online bookings only"]].map(([k, v]) => (
                  <div key={k} className="v2-glass rounded-[20px] px-3.5 py-3">
                    <dd className="text-lg font-extrabold tracking-tight sm:text-xl">{k}</dd>
                    <dt className="v2-sub mt-0.5 text-[11px] font-medium leading-snug sm:text-xs">{v}</dt>
                  </div>
                ))}
              </dl>
            </div>

            {/* Two phones: the owner's day behind, the customer's booking screen in front */}
            <div className="relative mx-auto h-[34rem] w-full max-w-[26rem] sm:h-[40rem] sm:max-w-[34rem] lg:max-w-none">
              <div className="absolute left-[2%] top-[14%] hidden w-[46%] -rotate-[7deg] sm:block lg:left-0" aria-hidden="true">
                <div className="v2-phone">
                  <div className="v2-screen"><div className="v2-island" /><StatusBar /><OwnerScreen /></div>
                </div>
              </div>
              <div className="absolute left-1/2 top-0 w-[72%] -translate-x-1/2 sm:left-auto sm:right-[4%] sm:w-[50%] sm:translate-x-0 lg:right-[6%]">
                <div className="v2-phone">
                  <div className="v2-screen">
                    <div className="v2-island" />
                    <StatusBar light />
                    <BookingDemo days={nextDays()} href={demoHref} weekday={30} weekend={40} />
                    <div className="v2-homebar" />
                  </div>
                </div>
              </div>
              <div className="v2-glass v2-float absolute left-0 top-[6%] hidden w-[13.5rem] sm:flex items-center gap-3 rounded-[22px] p-3 sm:left-[18%] lg:left-[14%]" aria-hidden="true">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-blue-600 text-sm font-extrabold text-white">B</span>
                <span className="min-w-0 text-left">
                  <span className="flex items-center justify-between gap-2 text-[11px] font-extrabold">Slot locked<span className="v2-sub text-[10px] font-semibold">now</span></span>
                  <span className="v2-sub block text-[11px] leading-snug">Sat 10:30 am, paid by DuitNow QR</span>
                </span>
              </div>
              <div className="v2-glass v2-float-2 absolute bottom-[5%] left-[4%] hidden w-[8.2rem] rounded-[22px] p-3 text-center sm:block lg:left-[3%]" aria-hidden="true">
                <div className="v2-qr" dangerouslySetInnerHTML={{ __html: qr }} />
                <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">QR ticket</p>
                <p className="text-sm font-extrabold tracking-[0.14em]">BK7Q2LA4</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Venue types */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="max-w-2xl">
            <h2 className={h2}>Built for any venue that sells time</h2>
            <p className={`${lead} mt-4`}>A court by the hour, a chair for forty minutes or an arena for the group. If your business runs on slots, it fits.</p>
          </div>
          <Link href="/v2/explore" className="v2-btn-soft">Explore venues</Link>
        </Reveal>
        <ul className="v2-rail mt-9 sm:mt-12">
          {TYPES.map((c, k) => {
            const n = counts[c.id] ?? 0;
            return (
              <Reveal as="li" key={c.id} delay={k * 80}>
                <Link href={n > 0 ? `/v2/explore?category=${c.id}` : "/v2/business"} className="v2-photo v2-lift aspect-[3/4]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.img} alt={c.alt} loading="lazy" />
                  {n > 0 ? <span className="v2-over v2-glass-dark left-3.5 top-3.5 rounded-full px-3 py-1.5 text-xs font-bold">{n} to book now</span> : null}
                  <span className="v2-over inset-x-0 bottom-0 block p-5 text-white">
                    <span className="block text-xl font-extrabold tracking-tight">{c.name}</span>
                    <span className="mt-1 block text-sm leading-snug text-white/80">{c.line}</span>
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* The system, as a bento grid */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className={h2}>One system behind every booking</h2>
          <p className={`${lead} mt-4`}>The slot a customer books online is the same slot your counter staff see. Nothing is copied from a chat into a diary.</p>
        </Reveal>
        <div className="mt-10 grid gap-4 sm:mt-14 lg:grid-cols-12 lg:gap-5">
          <Reveal as="article" className="v2-card flex flex-col overflow-hidden p-6 sm:p-8 lg:col-span-7">
            <h3 className="text-xl font-extrabold tracking-tight sm:text-2xl">A calendar that cannot be double booked</h3>
            <p className="v2-sub mt-2 max-w-md text-sm leading-relaxed sm:text-base">Courts, chairs or stations side by side. A slot locks the moment it is taken, online or at the counter.</p>
            <div className="mt-8 flex flex-1 items-end"><CalendarMock /></div>
          </Reveal>

          <Reveal as="article" delay={80} className="v2-ink-card flex flex-col p-6 sm:p-8 lg:col-span-5">
            <h3 className="text-xl font-extrabold tracking-tight sm:text-2xl">You hear about it the second it happens</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300 sm:text-base">Each booking, payment and cancellation reaches the venue at once.</p>
            <ul className="mt-8 flex flex-1 flex-col justify-end gap-2.5" aria-label="Example alerts">
              {NOTES.map(([title, body, when], k) => (
                <li key={title} className="v2-glass-dark flex items-center gap-3 rounded-[20px] p-3" style={{ opacity: 1 - k * 0.16, transform: `scale(${1 - k * 0.03})` }}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-blue-600 text-sm font-extrabold">B</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-[13px] font-extrabold">{title}<span className="text-[11px] font-semibold text-white/60">{when}</span></span>
                    <span className="block text-[13px] leading-snug text-white/75">{body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal as="article" className="v2-photo min-h-[22rem] lg:col-span-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/venues/hurdis/about-img2.jpg" alt="Inside Hurdis LaserTag Arena" loading="lazy" />
            <span className="v2-over v2-glass-dark left-4 top-4 rounded-full px-3 py-1.5 text-xs font-bold">Live on BookItLah</span>
            <span className="v2-over inset-x-0 bottom-0 block p-6 text-white">
              <span className="block text-xl font-extrabold tracking-tight">Price by the person, or by the hour</span>
              <span className="mt-1.5 block text-sm leading-snug text-white/80">Group sizes, weekend rates and peak pricing are worked out for the customer before they pay.</span>
            </span>
          </Reveal>

          <Reveal as="article" delay={80} className="v2-card flex flex-col p-6 sm:p-8 lg:col-span-4">
            <h3 className="text-xl font-extrabold tracking-tight">A counter POS for walk-ins</h3>
            <p className="v2-sub mt-2 text-sm leading-relaxed">Ring up bookings, services and stock in one sale.</p>
            <div className="mt-6 flex flex-1 items-end justify-center"><PosMock className="max-w-[19rem]" /></div>
          </Reveal>

          <Reveal as="article" delay={160} className="v2-card flex flex-col p-6 sm:p-8 lg:col-span-4">
            <h3 className="text-xl font-extrabold tracking-tight">The day in three numbers</h3>
            <p className="v2-sub mt-2 text-sm leading-relaxed">Bookings, money collected and what is still open.</p>
            <div className="mt-6 grid flex-1 grid-cols-2 content-end gap-3" aria-label="Example figures">
              <div className="rounded-[22px] bg-[var(--v2-fill)] p-4">
                <svg viewBox="0 0 80 80" className="mx-auto w-20" role="img" aria-label="18 of 24 slots filled">
                  <circle cx="40" cy="40" r="32" fill="none" stroke="currentColor" strokeWidth="9" opacity="0.12" />
                  <circle cx="40" cy="40" r="32" fill="none" stroke="#2563eb" strokeWidth="9" strokeLinecap="round" strokeDasharray="150.8 201" transform="rotate(-90 40 40)" />
                  <text x="40" y="45" textAnchor="middle" fontSize="18" fontWeight="800" fill="currentColor">75%</text>
                </svg>
                <p className="mt-2 text-center text-xs font-bold">Slots filled</p>
              </div>
              <div className="flex flex-col justify-between rounded-[22px] bg-[var(--v2-fill)] p-4">
                <div className="flex h-16 items-end gap-1.5" aria-hidden="true">
                  {[38, 52, 44, 60, 72, 100, 86].map((h, k) => (
                    <span key={k} className={`flex-1 rounded-full ${k === 5 ? "bg-blue-600" : "bg-blue-600/30"}`} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <p className="mt-2 text-xs font-bold">This week</p>
              </div>
              <div className="col-span-2 flex items-center justify-between rounded-[22px] bg-blue-600 px-4 py-3.5 text-white">
                <span className="text-xs font-bold text-blue-100">Collected today</span>
                <span className="text-xl font-extrabold tabular-nums">RM1,240</span>
              </div>
            </div>
            <p className="v2-sub mt-3 text-[11px]">Example figures.</p>
          </Reveal>
        </div>
      </section>

      {/* Venues that are live */}
      {venues.length ? (
        <section className={`${wrap} pt-16 sm:pt-24`}>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h2 className={h2}>Book one now</h2>
            <Link href="/v2/explore" className="v2-btn-soft">See all venues</Link>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {venues.map((v) => (
              <Link key={v.id} href={`/v2/v/${v.slug}`} className="v2-card v2-lift group block overflow-hidden p-2.5">
                <span className="relative block aspect-[16/11] overflow-hidden rounded-[20px] bg-zinc-200 dark:bg-zinc-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {coverFor(v) ? <img src={coverFor(v)!} alt={v.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /> : null}
                  <span className="v2-glass-dark absolute left-2.5 top-2.5 rounded-full px-3 py-1.5 text-xs font-bold">{CAT_LABEL[v.category] ?? "Venue"}</span>
                </span>
                <span className="flex items-end justify-between gap-3 px-3 pb-3 pt-4">
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-extrabold tracking-tight">{v.name}</span>
                    <span className="v2-sub block truncate text-sm">{v.area || v.address}</span>
                  </span>
                  {v.from_cents != null ? (
                    <span className="shrink-0 text-right">
                      <span className="v2-sub block text-[11px] font-semibold">from</span>
                      <span className="block text-base font-extrabold tabular-nums">{rm(v.from_cents)}</span>
                    </span>
                  ) : null}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* How it works */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <Reveal>
            <h2 className={h2}>Live in an afternoon</h2>
            <p className={`${lead} mt-4`}>Add your courts, chairs or stations, set your hours and prices, and share the link. There is nothing to install.</p>
            <Link href="/v2/business" className="v2-btn-ink mt-8">See everything for venues</Link>
          </Reveal>
          <ol className="v2-card divide-y divide-[var(--v2-line)] px-6 sm:px-8">
            {STEPS.map(([title, body], k) => (
              <li key={title} className="flex gap-5 py-6 sm:py-7">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-base font-extrabold text-white">{k + 1}</span>
                <span>
                  <span className="block text-lg font-extrabold tracking-tight">{title}</span>
                  <span className="v2-sub mt-1 block text-sm leading-relaxed sm:text-base">{body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Packages */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="flex flex-col items-center text-center">
          <h2 className={h2}>Three packages, one free trial</h2>
          <p className={`${lead} mt-4 max-w-2xl`}>No setup fee. Commission is 2% of bookings paid online, capped at RM100 per outlet a month. Walk-ins and counter sales carry none.</p>
        </Reveal>
        <div className="flex flex-col items-center">
          <PlanSwitch plans={plans} />
        </div>
        <p className="mt-6 text-center"><Link href="/v2/pricing" className="text-sm font-bold text-blue-600 hover:underline dark:text-blue-400">Compare every feature</Link></p>
      </section>

      {/* Closing call */}
      <section className="px-3 py-16 sm:px-5 sm:py-24">
        <div className="relative mx-auto max-w-[84rem] overflow-hidden rounded-[30px] bg-zinc-950 sm:rounded-[40px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/venues/badminton.jpg" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/20" />
          <div className={`${wrap} relative py-14 sm:py-20 lg:py-24`}>
            <h2 className="max-w-2xl text-balance text-[2.2rem] font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">Stop managing bookings on WhatsApp.</h2>
            <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-zinc-300 sm:text-lg">Start with a {TRIAL_DAYS}-day free trial. No card, no setup fee, and your data stays yours if you leave.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/auth/register?as=business" className="v2-btn">Start free trial</Link>
              <a href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer" className="v2-btn-white">Talk to us on WhatsApp</a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
