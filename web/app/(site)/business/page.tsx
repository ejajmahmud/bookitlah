import Link from "next/link";

export const metadata = { title: "For business", description: "Bookings, counter sales and staff in one system for sports venues, barbershops, gaming centres and salons." };

const FEATURES = [
  ["Your own booking page", "One link to share on Instagram, Google and WhatsApp. Customers see live slots and book in under a minute."],
  ["Slots that cannot be sold twice", "A slot locks the moment it is booked, online or at the counter. No more double bookings from a paper diary."],
  ["Counter POS and inventory", "Ring up walk-ins, services and products. Stock goes down as you sell and low items are flagged."],
  ["QR check-in", "Customers show their ticket and your staff scan them in from any phone."],
  ["Deposits by DuitNow QR and FPX", "Collect a deposit when the booking is made, straight into your own payment gateway account."],
  ["Invoices by email", "Every paid booking and counter sale produces an invoice your customer receives directly."],
  ["WhatsApp bot and reminders", "Customers book by chat and get reminded before their slot. Fewer no-shows, fewer calls to answer."],
  ["Boss on WhatsApp", "Ask for today's numbers, block a court or send an offer, without opening a laptop."],
  ["Peak and off-peak pricing", "Charge more for the Friday 8pm slot and less for Tuesday afternoon, automatically."],
  ["Staff commissions and payroll", "Sales are credited to the staff member who did the work. Month-end numbers are already added up."],
  ["Slot filler, waitlist and win-back", "Quiet hours get an offer, cancellations go to the waitlist, and lapsed customers get a nudge."],
  ["AI Assistant", "Ask questions about your own business in plain language and get answers from your real numbers."],
];

const WHO = [
  ["Sports venues", "Futsal, badminton and pickleball courts, by the hour.", "/images/venues/badminton.jpg"],
  ["Barbershops", "Chairs, barbers and services with different durations.", "/images/venues/barber-1.jpg"],
  ["Gaming centres", "PC and console stations, packages and memberships.", "/images/venues/gaming-1.jpg"],
  ["Salons", "Appointments, stylists, products and commissions.", "/images/venues/salon-1.jpg"],
];

export default function Business() {
  return (
    <main>
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-600">For business</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-6xl dark:text-white">Bookings, counter sales and staff in one system.</h1>
        <p className="bk-muted mt-5 max-w-2xl text-lg">Built in Kuala Lumpur by Zylax Technologies for sports venues, barbershops, gaming centres and salons. From RM79 a month, with a 14-day free trial and no setup fee.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/auth/register?as=business" className="bk-btn !px-6 !py-3">Start free trial</Link>
          <Link href="/launch" className="bk-btn-ghost !px-6 !py-3">Founding venue offer</Link>
          <Link href="/pricing" className="bk-btn-ghost !px-6 !py-3">See packages</Link>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {WHO.map(([name, text, img]) => (
            <div key={name} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="p-4"><h2 className="font-bold text-zinc-950 dark:text-white">{name}</h2><p className="bk-muted mt-1 text-sm">{text}</p></div>
            </div>
          ))}
        </div>
      </section>
      <section className="border-y border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">What you get</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([title, text]) => (
              <div key={title} className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
                <h3 className="font-bold text-zinc-950 dark:text-white">{title}</h3>
                <p className="bk-muted mt-1.5 text-sm leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
          <p className="bk-muted mt-4 text-xs">Some features depend on your package. See <Link className="bk-link" href="/pricing">packages and pricing</Link>.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6">
        <h2 className="text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">Set up in an afternoon</h2>
        <p className="bk-muted mx-auto mt-3 max-w-xl">Tell us your outlets, services or courts, opening hours and prices. We help you set up your booking page and staff accounts.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/auth/register?as=business" className="bk-btn !px-6 !py-3">Start free trial</Link>
          <Link href="/contact" className="bk-btn-ghost !px-6 !py-3">Talk to us</Link>
        </div>
      </section>
    </main>
  );
}
