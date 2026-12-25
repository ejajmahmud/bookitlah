import { CalendarMock, ClosingMock, ComparisonGraphic, PosMock, RevenueInfographic, TicketMock } from "@/components/illustrations";
import { Reveal } from "@/components/reveal";
import { soon } from "@/lib/live";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import Link from "next/link";
import type { ReactNode } from "react";
import { Check, Closing, h1, h2, h3, lead, wrap } from "../kit";
import { type PlanCard, PlanSwitch } from "../widgets";

export const metadata = { title: "For venues", description: "Bookings, counter sales and staff in one system for sports venues, barbershops, gaming centres and salons." };
export const dynamic = "force-dynamic";

const WHO = [
  { name: "Sports venues", line: "Futsal, badminton and pickleball courts, by the hour.", img: "/images/venues/badminton.jpg", alt: "Badminton courts under lights" },
  { name: "Barbershops", line: "Chairs, barbers and services with different durations.", img: "/images/venues/barber-2.jpg", alt: "A barber at work" },
  { name: "Gaming centres", line: "PC and console stations, packages and memberships.", img: "/images/venues/gaming-1.jpg", alt: "A row of gaming stations" },
  { name: "Salons", line: "Appointments, stylists, products and commissions.", img: "/images/venues/salon-1.jpg", alt: "A salon interior" },
];

const DAY: { when: string; title: string; text: string; points: string[]; mock: ReactNode }[] = [
  { when: "Before you open", title: "The day is already on the calendar", text: "Bookings made overnight on your booking page are sitting in the right court, chair or station, with the deposit recorded against each one.", points: ["Live slots that cannot be sold twice", "Weekly regulars repeat without rebooking", "Move a booking to another time when plans change"], mock: <CalendarMock /> },
  { when: "Through the day", title: "Walk-ins and products go through one counter", text: "Your staff ring up a court, a haircut or a drink in the same sale. The slot is taken off the calendar and the stock count goes down.", points: ["Cash, DuitNow QR, card terminal or bank transfer", "Inventory with low stock flags", "Each sale credited to the staff member who made it"], mock: <PosMock className="mx-auto max-w-[20rem]" /> },
  { when: "At the busy hour", title: "Customers arrive with a ticket, not a screenshot", text: "Every booking has a QR ticket. Staff scan it from any phone and the booking is checked in. No scrolling through chats to find a name.", points: ["QR check-in from any phone", "Invoice emailed to the customer", "Reminders before the slot, in Pro"], mock: <TicketMock className="mx-auto max-w-[17rem]" /> },
  { when: "When you close", title: "The numbers are added up for you", text: "Cash closing sets the drawer against what came in by each payment method. Reports and exports are there when you want them.", points: ["Cash closing by payment method", "Sales reports you can export", "Staff commissions worked out, in Pro"], mock: <ClosingMock className="mx-auto max-w-[20rem]" /> },
];

type Item = [title: string, text: string, tag?: string];
const JOBS: { title: string; text: string; items: Item[] }[] = [
  { title: "Take bookings", text: "Let customers book themselves, at any hour, without a slot ever being sold twice.", items: [
    ["Your own booking page", "One link to share on Instagram, Google and WhatsApp. Customers see live slots and book in under a minute."],
    ["Slots that lock", "A slot locks the moment it is booked, online or at the counter."],
    ["Repeat bookings", "A weekly team or a regular customer keeps the same slot without booking again."],
    ["Booking moves", "Move a booking to another time when plans change, and the calendar stays right."],
    ["WhatsApp bot and reminders", "Customers book by chat and get reminded before their slot.", "Pro"],
    ["Waitlist", "When someone cancels, the slot is offered to the people waiting for it.", "Pro"],
  ] },
  { title: "Get paid", text: "Collect money when the booking is made, and keep the paperwork out of your evenings.", items: [
    ["Deposits by DuitNow QR and FPX", "Collect a deposit at booking, straight into your own payment gateway account."],
    ["Invoices by email", "Every paid booking and counter sale produces an invoice your customer receives directly."],
    ["Refund queue", "Refunds that are due sit in one list, so none is forgotten."],
    ["Promo codes", "Create a discount code for a quiet week or a new service."],
    ["Peak and off-peak pricing", "Charge more for the Friday 8pm slot and less for Tuesday afternoon, automatically.", "Pro"],
  ] },
  { title: "Run the counter", text: "One screen for the people standing in front of you.", items: [
    ["Counter POS", "Ring up walk-ins, services and products, paid by cash, DuitNow QR, card terminal or bank transfer."],
    ["Inventory", "Stock goes down as you sell and low items are flagged."],
    ["QR check-in", "Customers show their ticket and your staff scan them in from any phone."],
    ["Cash closing", "Close the day against what came in by each payment method."],
  ] },
  { title: "Manage staff", text: "Give each person their own sign in and see who did what.", items: [
    ["Staff accounts", "Owner, manager and staff roles. Up to 5 accounts on Starter, unlimited on Pro and Multi-branch."],
    ["Staff commissions", "Sales are credited to the staff member who did the work. Month-end numbers are already added up.", "Pro"],
    ["Boss on WhatsApp", "Ask for today's numbers, block a court or send an offer, without opening a laptop.", "Pro"],
    ["Multi-outlet analytics", "See every branch together when you run more than one outlet.", "Multi-branch"],
  ] },
  { title: "Grow", text: "Fill the quiet hours and bring back the customers you have not seen for a while.", items: [
    ["Customer list", "Every customer and their bookings in one place, ready to export."],
    ["Reports and exports", "Sales and bookings for any period, ready to export."],
    ["Slot filler and win-back", "Quiet hours get an offer and lapsed customers get a nudge.", "Pro"],
    ["Memberships and packages", "Sell memberships and packages of sessions to your regulars.", "Pro"],
    ["AI Assistant", "Ask questions about your own business in plain language and get answers from your real numbers.", "Pro"],
  ] },
];

export default function Business() {
  const trial = `Start ${TRIAL_DAYS}-day free trial`;
  const plans: PlanCard[] = [
    { id: "starter", name: PLANS.starter.name, monthly: "RM79", yearly: "RM790", blurb: "One small outlet with up to 5 staff.", points: ["Booking page, live slots and calendar", "Counter POS and inventory", "QR check-in and invoices by email", "Up to 5 staff accounts"], href: "/auth/register?as=business", cta: trial, featured: false },
    { id: "pro", name: PLANS.pro.name, monthly: "RM149", yearly: "RM1,490", blurb: "One busy outlet that wants automation.", points: ["Everything in Starter", "WhatsApp bot, reminders and Boss on WhatsApp", "Peak pricing and staff commissions", "AI Assistant, unlimited staff accounts"].map(soon), href: "/auth/register?as=business", cta: trial, featured: true },
    { id: "multi", name: PLANS.multi.name, monthly: "From RM299", yearly: null, blurb: "Two or more outlets, seen together.", points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager"], href: "/contact", cta: "Get a quote", featured: false },
  ];
  return (
    <main>
      {/* Hero */}
      <section className="px-3 pt-4 sm:px-5 sm:pt-5">
        <div className="v2-stage mx-auto max-w-[84rem]">
          <div className={`${wrap} grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-20`}>
            <div className="min-w-0">
              <p className="v2-tag">For venues</p>
              <h1 className={`${h1} mt-5`}>Bookings, counter sales and staff in one system.</h1>
              <p className={`${lead} mt-5 max-w-xl`}>Built in Kuala Lumpur by Zylax Technologies for sports venues, barbershops, gaming centres and salons. From RM79 a month, with a {TRIAL_DAYS}-day free trial and no setup fee.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/auth/register?as=business" className="v2-btn">Start free trial</Link>
                <Link href="/v2/launch" className="v2-btn-white shadow-[0_0_0_1px_rgb(9_9_11/0.08)]">Founding venue offer</Link>
              </div>
            </div>
            <div className="relative">
              <div className="v2-photo aspect-[5/4] sm:aspect-[4/3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/venues/futsal.jpg" alt="A futsal court under lights" />
                <span className="v2-over v2-glass-dark left-4 top-4 rounded-full px-3 py-1.5 text-xs font-bold">Courts, chairs and stations</span>
              </div>
              <div className="v2-card -mt-16 ml-auto mr-3 w-[88%] p-3 sm:-mt-24 sm:mr-6 sm:w-[78%] sm:p-4 relative z-[3]">
                <CalendarMock />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Who it is for */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>Any venue that sells time</h2>
          <p className={`${lead} mt-4`}>A court by the hour, a chair for forty minutes or a station for the evening. If your business runs on slots, BookItLah is built around them.</p>
        </Reveal>
        <ul className="v2-rail mt-9 sm:mt-12">
          {WHO.map((c, k) => (
            <Reveal as="li" key={c.name} delay={k * 80}>
              <div className="v2-photo aspect-[3/4]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.img} alt={c.alt} loading="lazy" />
                <span className="v2-over inset-x-0 bottom-0 block p-5 text-white">
                  <span className="block text-xl font-extrabold tracking-tight">{c.name}</span>
                  <span className="mt-1 block text-sm leading-snug text-white/80">{c.line}</span>
                </span>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* A day at the venue */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>From the first booking to the last ringgit counted</h2>
          <p className={`${lead} mt-4`}>One day at your venue, in four parts.</p>
        </Reveal>
        <div className="mt-10 grid gap-4 sm:mt-14 lg:grid-cols-2 lg:gap-5">
          {DAY.map((d, i) => (
            <Reveal as="article" key={d.title} delay={(i % 2) * 80} className="v2-card flex flex-col p-6 sm:p-8">
              <p className="flex items-center gap-3 text-sm font-bold"><span className="v2-num">{i + 1}</span><span className="v2-sub">{d.when}</span></p>
              <h3 className={`${h3} mt-4`}>{d.title}</h3>
              <p className="v2-sub mt-2 text-[0.95rem] leading-relaxed">{d.text}</p>
              <ul className="mt-5 space-y-2.5 text-sm font-semibold">
                {d.points.map((p) => <li key={p} className="flex gap-2.5"><Check />{p}</li>)}
              </ul>
              <div className="mt-8 flex flex-1 items-center rounded-[22px] bg-[var(--v2-fill)] p-4 sm:p-6"><div className="w-full">{d.mock}</div></div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Flow */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>Three ways in, one calendar, no retyping</h2>
          <p className={`${lead} mt-4`}>Wherever a booking starts, it ends up in the same place. Payments, invoices and reports follow from it without anyone copying figures across.</p>
        </Reveal>
        <div className="v2-art mt-10"><RevenueInfographic /></div>
      </section>

      {/* Features by job */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>What you get, grouped by the job it does</h2>
          <p className={`${lead} mt-4`}>Features marked Pro or Multi-branch need that package. Everything else is in every package, including Starter.</p>
        </Reveal>
        <div className="mt-10 gap-5 sm:mt-14 lg:columns-2">
          {JOBS.map((j, i) => (
            <section key={j.title} className="v2-card mb-4 break-inside-avoid p-6 sm:p-8 lg:mb-5">
              <p className="flex items-center gap-3"><span className="v2-num">{i + 1}</span><span className={h3}>{j.title}</span></p>
              <p className="v2-sub mt-3 text-[0.95rem] leading-relaxed">{j.text}</p>
              <dl className="v2-list mt-5">
                {j.items.map(([title, text, tag]) => (
                  <div key={title} className="py-4 last:pb-0">
                    <dt className="flex flex-wrap items-center gap-2 text-base font-extrabold tracking-tight">{soon(title)}{tag ? <span className="v2-tag">{tag}</span> : null}</dt>
                    <dd className="v2-sub mt-1 text-sm leading-relaxed">{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </section>

      {/* Before and after */}
      <section className={`${wrap} pt-12 sm:pt-20`}>
        <Reveal className="max-w-2xl">
          <h2 className={h2}>The same six jobs, without the diary</h2>
          <p className={`${lead} mt-4`}>If you take bookings by WhatsApp and write them in a book today, this is what each job looks like afterwards.</p>
        </Reveal>
        <div className="v2-art v2-card mt-10 overflow-hidden"><ComparisonGraphic className="!border-0" /></div>
      </section>

      {/* Packages */}
      <section className={`${wrap} pt-16 sm:pt-24`}>
        <Reveal className="flex flex-col items-center text-center">
          <h2 className={h2}>What is included in each package</h2>
          <p className={`${lead} mt-4 max-w-2xl`}>Every package has a {TRIAL_DAYS}-day free trial and no setup fee. Commission is 2% of bookings paid online, capped at RM100 per outlet a month.</p>
        </Reveal>
        <div className="flex flex-col items-center"><PlanSwitch plans={plans} /></div>
        <p className="mt-6 text-center"><Link href="/v2/pricing" className="v2-link text-sm">Compare every feature</Link></p>
      </section>

      <Closing title="Set up in an afternoon" text="Tell us your outlets, services or courts, opening hours and prices. We help you set up your booking page and staff accounts. WhatsApp support, 9am to 9pm, Malaysia time." img="/images/venues/gaming-2.jpg">
        <Link href="/auth/register?as=business" className="v2-btn">Start free trial</Link>
        <Link href="/contact" className="v2-btn-white">Talk to us</Link>
      </Closing>
    </main>
  );
}
