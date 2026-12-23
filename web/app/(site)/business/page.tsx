import { Arrow, CalendarMock, ClosingMock, ComparisonGraphic, eyebrowCls, h1Cls, h3Cls, leadCls, PosMock, RevenueInfographic, SectionHead, sectionCls, Tick, TicketMock, wrapCls } from "@/components/illustrations";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { soon } from "@/lib/live";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = { title: "For business", description: "Bookings, counter sales and staff in one system for sports venues, barbershops, gaming centres and salons." };

export const dynamic = "force-dynamic";

const WHO = [
  ["Sports venues", "Futsal, badminton and pickleball courts, by the hour.", "/images/venues/badminton.jpg"],
  ["Barbershops", "Chairs, barbers and services with different durations.", "/images/venues/barber-1.jpg"],
  ["Gaming centres", "PC and console stations, packages and memberships.", "/images/venues/gaming-1.jpg"],
  ["Salons", "Appointments, stylists, products and commissions.", "/images/venues/salon-1.jpg"],
];

const DAY: { when: string; title: string; text: string; points: string[]; mock: ReactNode }[] = [
  {
    when: "Before you open",
    title: "The day is already on the calendar",
    text: "Bookings made overnight on your booking page are sitting in the right court, chair or station, with the deposit recorded against each one.",
    points: ["Live slots that cannot be sold twice", "Weekly regulars repeat without rebooking", "Move a booking to another time when plans change"],
    mock: <CalendarMock />,
  },
  {
    when: "Through the day",
    title: "Walk-ins and products go through one counter",
    text: "Your staff ring up a court, a haircut or a drink in the same sale. The slot is taken off the calendar and the stock count goes down.",
    points: ["Cash, DuitNow QR, card terminal or bank transfer", "Inventory with low stock flags", "Each sale credited to the staff member who made it"],
    mock: <PosMock className="mx-auto max-w-[20rem]" />,
  },
  {
    when: "At the busy hour",
    title: "Customers arrive with a ticket, not a screenshot",
    text: "Every booking has a QR ticket. Staff scan it from any phone and the booking is checked in. No scrolling through chats to find a name.",
    points: ["QR check-in from any phone", "Invoice emailed to the customer", "Reminders before the slot, in Pro"],
    mock: <TicketMock className="mx-auto max-w-[17rem]" />,
  },
  {
    when: "When you close",
    title: "The numbers are added up for you",
    text: "Cash closing sets the drawer against what came in by each payment method. Reports and exports are there when you want them.",
    points: ["Cash closing by payment method", "Sales reports you can export", "Staff commissions worked out, in Pro"],
    mock: <ClosingMock className="mx-auto max-w-[20rem]" />,
  },
];

type Item = [title: string, text: string, tag?: string];
const JOBS: { title: string; text: string; items: Item[] }[] = [
  {
    title: "Take bookings",
    text: "Let customers book themselves, at any hour, without a slot ever being sold twice.",
    items: [
      ["Your own booking page", "One link to share on Instagram, Google and WhatsApp. Customers see live slots and book in under a minute."],
      ["Slots that lock", "A slot locks the moment it is booked, online or at the counter."],
      ["Repeat bookings", "A weekly team or a regular customer keeps the same slot without booking again."],
      ["Booking moves", "Move a booking to another time when plans change, and the calendar stays right."],
      ["WhatsApp bot and reminders", "Customers book by chat and get reminded before their slot.", "Pro"],
      ["Waitlist", "When someone cancels, the slot is offered to the people waiting for it.", "Pro"],
    ],
  },
  {
    title: "Get paid",
    text: "Collect money when the booking is made, and keep the paperwork out of your evenings.",
    items: [
      ["Deposits by DuitNow QR and FPX", "Collect a deposit at booking, straight into your own payment gateway account."],
      ["Invoices by email", "Every paid booking and counter sale produces an invoice your customer receives directly."],
      ["Refund queue", "Refunds that are due sit in one list, so none is forgotten."],
      ["Promo codes", "Create a discount code for a quiet week or a new service."],
      ["Peak and off-peak pricing", "Charge more for the Friday 8pm slot and less for Tuesday afternoon, automatically.", "Pro"],
    ],
  },
  {
    title: "Run the counter",
    text: "One screen for the people standing in front of you.",
    items: [
      ["Counter POS", "Ring up walk-ins, services and products, paid by cash, DuitNow QR, card terminal or bank transfer."],
      ["Inventory", "Stock goes down as you sell and low items are flagged."],
      ["QR check-in", "Customers show their ticket and your staff scan them in from any phone."],
      ["Cash closing", "Close the day against what came in by each payment method."],
    ],
  },
  {
    title: "Manage staff",
    text: "Give each person their own sign in and see who did what.",
    items: [
      ["Staff accounts", "Owner, manager and staff roles. Up to 5 accounts on Starter, unlimited on Pro and Multi-branch."],
      ["Staff commissions", "Sales are credited to the staff member who did the work. Month-end numbers are already added up.", "Pro"],
      ["Boss on WhatsApp", "Ask for today's numbers, block a court or send an offer, without opening a laptop.", "Pro"],
      ["Multi-outlet analytics", "See every branch together when you run more than one outlet.", "Multi-branch"],
    ],
  },
  {
    title: "Grow",
    text: "Fill the quiet hours and bring back the customers you have not seen for a while.",
    items: [
      ["Customer list", "Every customer and their bookings in one place, ready to export."],
      ["Reports and exports", "Sales and bookings for any period, ready to export."],
      ["Slot filler and win-back", "Quiet hours get an offer and lapsed customers get a nudge.", "Pro"],
      ["Memberships and packages", "Sell memberships and packages of sessions to your regulars.", "Pro"],
      ["AI Assistant", "Ask questions about your own business in plain language and get answers from your real numbers.", "Pro"],
    ],
  },
];

const PACKAGES: { id: "starter" | "pro" | "multi"; price: string; points: string[] }[] = [
  { id: "starter", price: "RM79", points: ["Booking page, live slots and calendar", "Counter POS and inventory", "QR check-in and invoices by email", "Up to 5 staff accounts"] },
  { id: "pro", price: "RM149", points: ["Everything in Starter", "WhatsApp bot, reminders and Boss on WhatsApp", "Peak pricing and staff commissions", "AI Assistant, unlimited staff accounts"] },
  { id: "multi", price: "From RM299", points: ["Everything in Pro, at every branch", "2 outlets included", "Multi-outlet analytics", "Dedicated onboarding manager"] },
];

export default function Business() {
  return (
    <main>
      {/* Hero */}
      <section className="border-b border-zinc-200 dark:border-zinc-800">
        <div className={`${wrapCls} grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:gap-14`}>
          <div className="min-w-0">
            <p className={eyebrowCls}>For business</p>
            <h1 className={`${h1Cls} mt-4`}>Bookings, counter sales and staff in one system.</h1>
            <p className={`${leadCls} mt-5 max-w-xl`}>Built in Kuala Lumpur by Zylax Technologies for sports venues, barbershops, gaming centres and salons. From RM79 a month, with a {TRIAL_DAYS}-day free trial and no setup fee.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/auth/register?as=business" className="bk-btn !px-6 !py-3">Start free trial</Link>
              <Link href="/launch" className="bk-btn-ghost !px-6 !py-3">Founding venue offer</Link>
              <Link href="/pricing" className="bk-btn-ghost !px-6 !py-3">See packages</Link>
            </div>
          </div>
          <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <CalendarMock />
          </div>
        </div>
      </section>

      {/* Who it is for */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <SectionHead eyebrow="Who it is for" title="Any venue that sells time">
          A court by the hour, a chair for forty minutes or a station for the evening. If your business runs on slots, BookItLah is built around them.
        </SectionHead>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5">
          {WHO.map(([name, text, img]) => (
            <article key={name} className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="flex-1 p-4 sm:p-5">
                <h3 className="text-base font-bold text-zinc-950 dark:text-white">{name}</h3>
                <p className="bk-muted mt-1.5 text-sm leading-relaxed">{text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* A day at the venue */}
      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead eyebrow="A day at your venue" title="From the first booking to the last ringgit counted" />
          <div className="mt-12 space-y-12 sm:mt-16 sm:space-y-20">
            {DAY.map((d, i) => (
              <article key={d.title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
                <div className={`min-w-0 ${i % 2 ? "lg:order-2" : ""}`}>
                  <p className="text-sm font-bold text-blue-600 dark:text-blue-400"><span className="tabular-nums">0{i + 1}</span><span className="mx-2 text-zinc-300 dark:text-zinc-600" aria-hidden="true">/</span><span className="text-zinc-500 dark:text-zinc-400">{d.when}</span></p>
                  <h3 className="mt-3 text-balance text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">{d.title}</h3>
                  <p className="bk-muted mt-4 text-base leading-relaxed">{d.text}</p>
                  <ul className="mt-6 space-y-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {d.points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5"><Tick className="mt-0.5 text-blue-600 dark:text-blue-400" />{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-3xl border border-zinc-200 bg-white p-4 sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">{d.mock}</div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Flow infographic */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <SectionHead eyebrow="How it fits together" title="Three ways in, one calendar, no retyping">
          Wherever a booking starts, it ends up in the same place. Payments, invoices and reports follow from it without anyone copying figures across.
        </SectionHead>
        <RevenueInfographic className="mt-12" />
      </section>

      {/* Feature breakdown by job */}
      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead eyebrow="Everything in it" title="What you get, grouped by the job it does">
            Features marked Pro or Multi-branch need that package. Everything else is in every package, including Starter.
          </SectionHead>
          <div className="mt-12">
            {JOBS.map((j, i) => (
              <section key={j.title} className="grid gap-x-12 gap-y-6 border-t border-zinc-200 py-10 lg:grid-cols-[17rem_1fr] dark:border-zinc-800">
                <div>
                  <p className="text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">0{i + 1}</p>
                  <h3 className="mt-1 text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">{j.title}</h3>
                  <p className="bk-muted mt-2 text-sm leading-relaxed">{j.text}</p>
                </div>
                <dl className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
                  {j.items.map(([title, text, tag]) => (
                    <div key={title}>
                      <dt className="flex flex-wrap items-center gap-2 text-base font-bold text-zinc-950 dark:text-white">
                        {soon(title)}
                        {tag ? <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold leading-none text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">{tag}</span> : null}
                      </dt>
                      <dd className="bk-muted mt-1.5 text-sm leading-relaxed">{text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </div>
      </section>

      {/* Before and after */}
      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className={`${wrapCls} ${sectionCls}`}>
          <SectionHead eyebrow="What changes" title="The same six jobs, without the diary">
            If you take bookings by WhatsApp and write them in a book today, this is what each job looks like afterwards.
          </SectionHead>
          <ComparisonGraphic className="mt-12" />
        </div>
      </section>

      {/* Packages */}
      <section className={`${wrapCls} ${sectionCls}`}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <SectionHead eyebrow="Packages" title="What is included in each package">
            Every package has a {TRIAL_DAYS}-day free trial and no setup fee. Commission is 2% of bookings paid online, capped at RM100 per outlet a month.
          </SectionHead>
          <Link href="/pricing" className="bk-link inline-flex items-center gap-1.5 text-sm">Compare every feature<Arrow /></Link>
        </div>
        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {PACKAGES.map((p) => (
            <article key={p.id} className={`flex flex-col rounded-2xl border p-6 sm:p-8 ${p.id === "pro" ? "border-blue-600 dark:border-blue-500" : "border-zinc-200 dark:border-zinc-800"}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className={h3Cls}>{PLANS[p.id].name}</h3>
                {p.id === "pro" ? <span className="rounded-full bg-blue-600 px-2.5 py-1 text-xs font-bold leading-none text-white">Recommended</span> : null}
              </div>
              <p className="mt-4 flex items-baseline gap-2"><span className="text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">{p.price}</span><span className="bk-muted text-sm">a month</span></p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm text-zinc-800 dark:text-zinc-200">
                {p.points.map((x) => (
                  <li key={x} className="flex items-start gap-2.5"><Tick className="mt-0.5 text-blue-600 dark:text-blue-400" />{soon(x)}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="bk-muted mt-5 text-sm">Online deposits are available once the payment gateway is activated for your outlet. Gateway charges are separate. <Link className="bk-link" href="/pricing">See packages and pricing</Link>.</p>
      </section>

      {/* Closing call to action */}
      <section className={`${wrapCls} pb-16 sm:pb-24`}>
        <div className="rounded-3xl bg-zinc-950 px-6 py-12 text-center sm:px-12 sm:py-16 dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800">
          <h2 className="mx-auto max-w-2xl text-balance text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">Set up in an afternoon</h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-base leading-relaxed text-zinc-300">Tell us your outlets, services or courts, opening hours and prices. We help you set up your booking page and staff accounts.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/auth/register?as=business" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-blue-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500">Start free trial</Link>
            <Link href="/contact" className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/25 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10">Talk to us</Link>
          </div>
          <p className="mt-6 text-sm text-zinc-400">WhatsApp support, 9am to 9pm, Malaysia time.</p>
        </div>
      </section>
    </main>
  );
}
