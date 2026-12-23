import { Arrow, BookingFlowGraphic, CalendarMock, eyebrowCls, h1Cls, h2Cls, h3Cls, leadCls, PhoneScreen, PosMock, SectionHead, sectionCls, Tick, TicketMock, wrapCls } from "@/components/illustrations";
import { getLang, tr } from "@/lib/i18n";
import { soon } from "@/lib/live";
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
  const liveCats = CATS.filter((c) => (counts[c.id] ?? 0) > 0);
  const catLabel = (c: string) => t((`cat_${c}` as any) in { cat_sports: 1, cat_barber: 1, cat_gaming: 1, cat_salon: 1, cat_other: 1 } ? (`cat_${c}` as any) : "cat_sports");
  return (
    <main>
      {/* Hero */}
      <section className="border-b border-zinc-200 dark:border-zinc-800">
        <div className={`${wrapCls} grid items-center gap-12 pb-20 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-24 lg:pt-20`}>
          <div className="min-w-0">
            {ownerFirst ? (
              <>
            <p className={eyebrowCls}>For sports venues, barbershops, gaming centres and salons</p>
            <h1 className={`${h1Cls} mt-4`}>Stop managing bookings on WhatsApp.</h1>
            <p className={`${leadCls} mt-5 max-w-xl`}>BookItLah gives your venue its own booking page with live slots, online payment and a counter POS. Customers book themselves, and the slot is locked the moment they do.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/auth/register?as=business" className="bk-btn !px-6 !py-3">Start free trial</Link>
              <Link href="/business" className="bk-btn-ghost !px-6 !py-3">See how it works</Link>
            </div>
            <ul className="mt-6 flex flex-col gap-2 text-sm font-medium text-zinc-700 sm:flex-row sm:flex-wrap sm:gap-x-6 dark:text-zinc-300">
              {OWNER_PROMISES.map((p) => (
                <li key={p} className="flex items-center gap-2"><Tick className="text-blue-600 dark:text-blue-400" />{p}</li>
              ))}
            </ul>
            <p className="bk-muted mt-6 text-sm">Here to book a slot? <Link href="/explore" className="bk-link">{t("nav_explore")}</Link></p>
              </>
            ) : (
              <>
            <p className={eyebrowCls}>Sports venues, barbershops, gaming centres and salons</p>
            <h1 className={`${h1Cls} mt-4`}>{t("hero_title")}</h1>
            <p className={`${leadCls} mt-5 max-w-xl`}>{t("hero_sub")}</p>
            <form action="/explore" className="mt-8 flex max-w-xl flex-col gap-1 rounded-2xl border border-zinc-200 bg-white p-2 shadow-lg shadow-zinc-950/5 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20 sm:flex-row sm:items-center dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-none">
              <label className="min-w-0 flex-1">
                <span className="sr-only">{t("search_what")}</span>
                <input name="q" placeholder={t("search_what")} className="w-full rounded-xl bg-transparent px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus-visible:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400" />
              </label>
              <label className="min-w-0 flex-1 border-t border-zinc-200 sm:border-l sm:border-t-0 dark:border-zinc-700">
                <span className="sr-only">{t("search_where")}</span>
                <input name="area" placeholder={t("search_where")} className="w-full rounded-xl bg-transparent px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus-visible:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400" />
              </label>
              <button className="bk-btn !rounded-xl !px-6 !py-3">{t("search_btn")}</button>
            </form>
            <ul className="mt-6 flex flex-col gap-2 text-sm font-medium text-zinc-700 sm:flex-row sm:flex-wrap sm:gap-x-6 dark:text-zinc-300">
              {PROMISES.map((p) => (
                <li key={p} className="flex items-center gap-2"><Tick className="text-blue-600 dark:text-blue-400" />{p}</li>
              ))}
            </ul>
              </>
            )}
          </div>
          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/venues/futsal.jpg" alt="An indoor futsal court under lights" className="aspect-[4/3] w-full rounded-3xl object-cover lg:aspect-[5/6]" />
            <div className="absolute right-4 top-4 flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 shadow-lg shadow-zinc-950/10 dark:bg-zinc-900">
              <span className="flex h-2 w-2 rounded-full bg-blue-600" aria-hidden="true" />
              <span className="text-xs font-bold text-zinc-950 dark:text-white">Court 2, 8:00 PM<span className="block font-medium text-zinc-500 dark:text-zinc-400">Locked the moment you book</span></span>
            </div>
            <div className="absolute -bottom-8 left-4 w-28 drop-shadow-2xl sm:w-36 lg:-left-10 lg:w-44">
              <PhoneScreen screen="slot" />
            </div>
          </div>
        </div>
      </section>

      {/* Categories: only the types that have a live venue */}
      {liveCats.length ? (
      <section className={`${wrapCls} ${sectionCls}`}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h2 className={h2Cls}>{t("browse")}</h2>
          <Link href="/explore" className="bk-link inline-flex items-center gap-1.5 text-sm">{t("nav_explore")}<Arrow /></Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5">
          {liveCats.map((c) => {
            const n = counts[c.id] ?? 0;
            return (
              <Link key={c.id} href={`/explore?category=${c.id}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-zinc-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <p className="text-base font-bold text-white sm:text-lg">{t(c.key)}</p>
                  <p className="mt-0.5 text-xs font-medium text-zinc-200">{`${n} ${n === 1 ? t("venue_one") : t("venues_count")}`}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      ) : null}

      {/* Featured venues, or an intentional state while the first venues are setting up */}
      <section className={`${wrapCls} pb-16 sm:pb-24`}>
        {venues.length ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 className={h2Cls}>{t("featured")}</h2>
              <Link href="/explore" className="bk-link inline-flex items-center gap-1.5 text-sm">{t("nav_explore")}<Arrow /></Link>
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
                <Link href="/explore" className="bk-btn !px-5 !py-2.5">{t("nav_explore")}</Link>
                <Link href="/business" className="bk-btn-ghost !px-5 !py-2.5">I run a venue</Link>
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
      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead eyebrow="For customers" title={t("how_title")} center />
          <BookingFlowGraphic className="mx-auto mt-12 max-w-4xl sm:mt-16" steps={[t("how_1"), t("how_2"), t("how_3")]} />
        </div>
      </section>

      {/* Product showcase */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <SectionHead eyebrow="For venues" title="Behind every booking, one system for the whole venue">
          The slot a customer books online is the same slot your counter staff see. Nothing is copied from a chat into a diary.
        </SectionHead>
        <div className="mt-12 grid gap-5 lg:grid-cols-12">
          <article className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A calendar that cannot be double booked</h3>
            <p className="bk-muted mt-2 max-w-md text-sm leading-relaxed">Courts, chairs or stations side by side. A slot locks the moment it is taken, online or at the counter.</p>
            <div className="mt-8 flex flex-1 items-end"><CalendarMock /></div>
          </article>
          <article className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A counter POS for walk-ins and products</h3>
            <p className="bk-muted mt-2 text-sm leading-relaxed">Ring up bookings, services and stock in one sale. Stock goes down as you sell.</p>
            <div className="mt-8 flex flex-1 items-end justify-center"><PosMock className="max-w-[20rem]" /></div>
          </article>
          <article className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className={h3Cls}>A QR ticket for every booking</h3>
            <p className="bk-muted mt-2 text-sm leading-relaxed">Customers show their ticket and staff scan them in from any phone.</p>
            <div className="mt-8 flex flex-1 items-end justify-center"><TicketMock className="max-w-[17rem]" /></div>
          </article>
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
              <Link href="/business" className="bk-btn !px-5 !py-2.5">See everything for venues</Link>
              <Link href="/pricing" className="bk-btn-ghost !px-5 !py-2.5">{t("nav_pricing")}</Link>
            </div>
          </article>
        </div>
      </section>

      {/* Owner call to action */}
      <section className={`${wrapCls} pb-16 sm:pb-24`}>
        <div className="grid overflow-hidden rounded-3xl bg-zinc-950 lg:grid-cols-[1.25fr_1fr] dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800">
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
              <Link href="/auth/register?as=business" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-500">{t("owner_cta")}</Link>
              <Link href="/pricing" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/25 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/10">{t("nav_pricing")}</Link>
            </div>
            <Link href="/launch" className="group mt-8 flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-white/5 px-4 py-3.5 transition-colors hover:bg-white/10">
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
