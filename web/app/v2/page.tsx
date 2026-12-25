import { Arrow, BookingFlowGraphic, CalendarMock, eyebrowCls, h2Cls, h3Cls, leadCls, PosMock, SectionHead, sectionCls, Tick, TicketMock, wrapCls } from "@/components/illustrations";
import { getLang, tr } from "@/lib/i18n";
import { Reveal } from "@/components/reveal";
import { soon } from "@/lib/live";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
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

const PROMISES = ["Live slots, not a request form", "Pay by DuitNow QR or FPX", "QR ticket sent by email"];
const OWNER_PROMISES = ["Live slots that cannot be sold twice", "Payment by DuitNow QR or FPX", "From RM79 a month, with a 14-day free trial"];
/** Until this many venues are live, the home page speaks to venue owners first. */
const OWNER_FIRST_BELOW = 10;

const HERO_PHOTOS = ["/images/venues/futsal.jpg", "/images/venues/barber-2.jpg", "/images/venues/gaming-2.jpg", "/images/venues/salon-1.jpg"];

const TYPES: { id: string; key: "cat_sports" | "cat_barber" | "cat_gaming" | "cat_salon"; img: string; alt: string; line: string }[] = [
  { id: "sports", key: "cat_sports", img: "/images/venues/badminton.jpg", alt: "Indoor badminton courts", line: "Futsal, badminton and pickleball courts, by the hour." },
  { id: "barber", key: "cat_barber", img: "/images/venues/barber-1.jpg", alt: "A barbershop with a row of chairs", line: "A chair and a barber, by the cut." },
  { id: "gaming", key: "cat_gaming", img: "/images/venues/gaming-1.jpg", alt: "Rows of gaming stations", line: "PC, console and laser tag sessions, by the station or the group." },
  { id: "salon", key: "cat_salon", img: "/images/venues/salon-2.jpg", alt: "A salon with styling stations", line: "Stylists, treatments and rooms, by the appointment." },
];

const HOME_PACKAGES: { id: "starter" | "pro" | "multi"; price: string; points: string[] }[] = [
  { id: "starter", price: "RM79", points: ["Online booking page", "Counter POS and inventory", "QR check-in and invoices", "Up to 5 staff accounts"] },
  { id: "pro", price: "RM149", points: ["Everything in Starter", "Unlimited staff accounts", "Peak pricing and staff commissions", "AI Assistant", "WhatsApp bot and reminders"] },
  { id: "multi", price: "From RM299", points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager"] },
];

const OWNER_FACTS: [string, string][] = [
  ["RM79", "a month for Starter, with no setup fee"],
  ["14 days", "free trial on every package"],
  ["2%", "on online bookings, capped at RM100 per outlet a month"],
];

export default async function Home() {
  const lang = await getLang();
  const t = tr(lang);
  const [venues, counts] = await Promise.all([listVenues({ limit: 6 }), categoryCounts()]);
  const liveTotal = Object.values(counts).reduce((x, y) => x + y, 0);
  const ownerFirst = liveTotal < OWNER_FIRST_BELOW;
  const catLabel = (c: string) => t((`cat_${c}` as any) in { cat_sports: 1, cat_barber: 1, cat_gaming: 1, cat_salon: 1, cat_other: 1 } ? (`cat_${c}` as any) : "cat_sports");
  return (
    <main>
      {/* Hero: real venue photos behind the headline, with a search panel for customers */}
      <section className="relative isolate overflow-hidden bg-zinc-950">
        <div className="absolute inset-0 -z-10" aria-hidden="true">
          {HERO_PHOTOS.map((src, k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className="bk-slide" style={{ animationDelay: `${k * 7 - 1}s` }} />
          ))}
          <div className="bk-hero-shade absolute inset-0" />
        </div>
        <div className={`${wrapCls} grid items-end gap-10 pb-12 pt-14 sm:pb-16 sm:pt-20 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14 lg:pb-24 lg:pt-32`}>
          <div className="min-w-0">
            {ownerFirst ? (
              <>
                <h1 className="text-balance text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-6xl">Stop managing bookings on WhatsApp.</h1>
                <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-zinc-200 sm:text-lg">BookItLah gives your venue its own booking page with live slots, online payment and a counter POS. Customers book themselves, and the slot is locked the moment they do.</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link href="/auth/register?as=business" className="bk-btn !px-6 !py-3">Start free trial</Link>
                  <Link href="/v2/business" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/30 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10">See how it works</Link>
                </div>
                <ul className="mt-8 flex flex-col gap-2 text-sm font-medium text-zinc-200 sm:flex-row sm:flex-wrap sm:gap-x-6">
                  {OWNER_PROMISES.map((x) => (
                    <li key={x} className="flex items-center gap-2"><Tick className="text-blue-400" />{x}</li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <h1 className="text-balance text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-6xl">{t("hero_title")}</h1>
                <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-zinc-200 sm:text-lg">{t("hero_sub")}</p>
                <ul className="mt-8 flex flex-col gap-2 text-sm font-medium text-zinc-200 sm:flex-row sm:flex-wrap sm:gap-x-6">
                  {PROMISES.map((x) => (
                    <li key={x} className="flex items-center gap-2"><Tick className="text-blue-400" />{x}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <form action="/v2/explore" className="rounded-2xl bg-white p-5 shadow-2xl shadow-zinc-950/40 sm:p-6 dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-700">
            <h2 className="text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">Here to book a slot?</h2>
            <p className="bk-muted mt-1 text-sm">See live times and book in under a minute.</p>
            <div className="mt-5 grid gap-3">
              <label className="block"><span className="bk-label">Type of venue</span>
                <select name="category" className="bk-input" defaultValue="">
                  <option value="">All venues</option>
                  {CATS.map((c) => <option key={c.id} value={c.id}>{t(c.key)}</option>)}
                </select>
              </label>
              <label className="block"><span className="bk-label">{t("search_where")}</span>
                <input name="area" placeholder="Petaling Jaya, Cheras, Subang" className="bk-input" />
              </label>
              <button className="bk-btn mt-1 w-full !py-3">{t("search_btn")}</button>
            </div>
          </form>
        </div>
      </section>

      {/* Venue types: a staggered wall of real photos */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2Cls}>Built for any venue that sells time</h2>
          <p className={`${leadCls} mt-4`}>A court by the hour, a chair for forty minutes or a station for the evening. If your business runs on slots, BookItLah fits.</p>
        </Reveal>
        <ul className="mt-10 grid grid-cols-2 gap-4 sm:mt-14 lg:grid-cols-4 lg:gap-5">
          {TYPES.map((c, k) => {
            const n = counts[c.id] ?? 0;
            return (
              <Reveal as="li" key={c.id} delay={k * 90} className={k % 2 ? "lg:mt-12" : ""}>
                <Link href={n > 0 ? `/v2/explore?category=${c.id}` : "/v2/business"} className="bk-tile group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-zinc-900 shadow-lg shadow-zinc-950/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.img} alt={c.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <p className="text-lg font-extrabold tracking-tight text-white sm:text-xl">{t(c.key)}</p>
                    <p className="mt-1 text-xs leading-snug text-zinc-200 sm:text-sm">{c.line}</p>
                    {n > 0 ? <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-zinc-950">{n} {n === 1 ? t("venue_one") : t("venues_count")} to book<Arrow /></p> : null}
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* Featured venues, or an intentional state while the first venues are setting up */}
      <section className={`${wrapCls} pb-16 sm:pb-24`}>
        {venues.length ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 className={h2Cls}>{t("featured")}</h2>
              <Link href="/v2/explore" className="bk-link inline-flex items-center gap-1.5 text-sm">{t("nav_explore")}<Arrow /></Link>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {venues.map((v) => (
                <VenueCard key={v.id} v={v} labels={{ from: t("from"), book: t("book_now"), directions: t("directions"), category: catLabel(v.category) }} />
              ))}
            </div>
          </>
        ) : (
          <div className="grid overflow-hidden rounded-2xl border border-zinc-200 lg:grid-cols-2 dark:border-zinc-800">
            <div className="flex flex-col justify-center p-6 sm:p-10">
              <p className={eyebrowCls}>Opening soon</p>
              <h2 className={`${h2Cls} mt-3`}>The first venues are setting up their booking pages</h2>
              <p className={`${leadCls} mt-4`}>BookItLah is opening venue by venue. Courts, chairs and stations will appear here with live slots as each one goes live.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/v2/explore" className="bk-btn !px-5 !py-2.5">{t("nav_explore")}</Link>
                <Link href="/v2/business" className="bk-btn-ghost !px-5 !py-2.5">I run a venue</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px bg-zinc-200 dark:bg-zinc-800">
              {["badminton", "barber-1", "gaming-1", "salon-1"].map((n) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={n} src={`/images/venues/${n}.jpg`} alt="" loading="lazy" className="aspect-[4/3] h-full w-full object-cover" />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="bk-band border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead title={t("how_title")} center />
          <BookingFlowGraphic className="mx-auto mt-12 max-w-4xl sm:mt-16" steps={[t("how_1"), t("how_2"), t("how_3")]} />
        </div>
      </section>

      {/* Product showcase */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <Reveal>
          <SectionHead title="Behind every booking, one system for the whole venue">
            The slot a customer books online is the same slot your counter staff see. Nothing is copied from a chat into a diary.
          </SectionHead>
        </Reveal>
        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <Reveal as="article" className="flex flex-col rounded-2xl bk-panel border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A calendar that cannot be double booked</h3>
            <p className="bk-muted mt-2 max-w-md text-sm leading-relaxed">Courts, chairs or stations side by side. A slot locks the moment it is taken, online or at the counter.</p>
            <div className="mt-8 flex flex-1 items-end"><CalendarMock /></div>
          </Reveal>
          <Reveal as="article" className="flex flex-col rounded-2xl bk-panel border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A counter POS for walk-ins and products</h3>
            <p className="bk-muted mt-2 text-sm leading-relaxed">Ring up bookings, services and stock in one sale. Stock goes down as you sell.</p>
            <div className="mt-8 flex flex-1 items-end justify-center"><PosMock className="max-w-[20rem]" /></div>
          </Reveal>
          <Reveal as="article" className="flex flex-col rounded-2xl bk-panel border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A QR ticket for every booking</h3>
            <p className="bk-muted mt-2 text-sm leading-relaxed">Customers show their ticket and staff scan them in from any phone.</p>
            <div className="mt-8 flex flex-1 items-end justify-center"><TicketMock className="max-w-[17rem]" /></div>
          </Reveal>
          <article className="flex flex-col justify-between rounded-2xl border border-zinc-200 p-6 sm:p-8 lg:col-span-7 dark:border-zinc-800">
            <div>
              <h3 className={h3Cls}>And the rest of the working day</h3>
              <ul className="mt-5 grid gap-x-8 gap-y-3 text-sm font-medium text-zinc-800 sm:grid-cols-2 dark:text-zinc-200">
                {["Your own booking page and link", "Payment by DuitNow QR and FPX", "Invoices emailed to the customer", "Inventory with low stock flags", "Promo codes and repeat bookings", "Refunds in one queue", "Cash closing at the end of the day", "Reports and exports", "Staff accounts with their own sign in", "WhatsApp bot and reminders, in Pro"].map((x) => (
                  <li key={x} className="flex items-start gap-2.5"><Tick className="mt-0.5 text-blue-600 dark:text-blue-400" />{soon(x)}</li>
                ))}
              </ul>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/v2/business" className="bk-btn !px-5 !py-2.5">See everything for venues</Link>
              <Link href="/v2/pricing" className="bk-btn-ghost !px-5 !py-2.5">{t("nav_pricing")}</Link>
            </div>
          </article>
        </div>
      </section>

      {/* Packages */}
      <section className="bk-band border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <Reveal className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <div className="max-w-2xl">
              <h2 className={h2Cls}>Three packages, and a {TRIAL_DAYS}-day free trial on each</h2>
              <p className={`${leadCls} mt-4`}>No setup fee. Commission is 2% of bookings paid online, capped at RM100 per outlet a month. Walk-ins and counter sales carry none.</p>
            </div>
            <Link href="/v2/pricing" className="bk-link inline-flex items-center gap-1.5 text-sm">Compare every feature<Arrow /></Link>
          </Reveal>
          <div className="mt-10 grid items-stretch gap-5 sm:mt-12 lg:grid-cols-3">
            {HOME_PACKAGES.map((c, k) => {
              const pro = c.id === "pro";
              return (
                <Reveal as="article" key={c.id} delay={k * 90} className={`flex flex-col rounded-3xl border p-6 sm:p-8 ${pro ? "bk-brand border-blue-600 bg-blue-600 text-white shadow-xl shadow-blue-600/25" : "bk-card !rounded-3xl !p-6 sm:!p-8"}`}>
                  <div className="flex min-h-7 items-center justify-between gap-3">
                    <h3 className={`text-lg font-bold ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{PLANS[c.id].name}</h3>
                    {pro ? <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold leading-none text-blue-700">Recommended</span> : null}
                  </div>
                  <p className="mt-5 flex items-baseline gap-2"><span className={`text-4xl font-extrabold tracking-tight ${pro ? "text-white" : "text-zinc-950 dark:text-white"}`}>{c.price}</span><span className={`text-sm ${pro ? "text-blue-100" : "bk-muted"}`}>a month</span></p>
                  <ul className={`mt-6 flex-1 space-y-2.5 text-sm ${pro ? "text-white" : "text-zinc-800 dark:text-zinc-200"}`}>
                    {c.points.map((x) => (
                      <li key={x} className="flex items-start gap-2.5"><Tick className={`mt-0.5 ${pro ? "text-white" : "text-blue-600 dark:text-blue-400"}`} /><span>{soon(x)}</span></li>
                    ))}
                  </ul>
                  <Link href={c.id === "multi" ? "/contact" : "/auth/register?as=business"} className={`mt-8 inline-flex items-center justify-center whitespace-nowrap rounded-lg px-4 py-3 text-sm font-bold transition-colors ${pro ? "bg-white text-blue-700 hover:bg-blue-50" : "bk-btn"}`}>{c.id === "multi" ? "Get a quote" : `Start ${TRIAL_DAYS}-day free trial`}</Link>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>


      {/* Owner call to action */}
      <section className={`${wrapCls} py-16 sm:py-24`}>
        <div className="grid overflow-hidden bk-deep rounded-3xl bg-zinc-950 lg:grid-cols-[1.25fr_1fr] dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800">
          <div className="p-6 sm:p-10 lg:p-14">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-400">For venue owners</p>
            <h2 className="mt-3 text-balance text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{t("owner_title")}</h2>
            <dl className="mt-8 grid gap-6 border-y border-white/10 py-6 sm:grid-cols-3">
              {OWNER_FACTS.map(([k, v]) => (
                <div key={k} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-sm leading-snug text-zinc-400">{v}</dt>
                  <dd className="text-2xl font-extrabold tracking-tight text-white">{k}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/auth/register?as=business" className="bk-btn !px-5 py-2.5 !font-bold">{t("owner_cta")}</Link>
              <Link href="/v2/pricing" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/25 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/10">{t("nav_pricing")}</Link>
            </div>
            <Link href="/v2/launch" className="group mt-8 flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-white/5 px-4 py-3.5 transition-colors hover:bg-white/10">
              <span className="text-sm font-semibold text-white"><span className="block text-xs font-bold uppercase tracking-wider text-blue-400">Founding venue offer</span>First 60 venues: Pro free for 12 months</span>
              <Arrow className="text-white transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <div className="relative hidden min-h-[20rem] lg:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/venues/barber-1.jpg" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          </div>
        </div>
      </section>
    </main>
  );
}
