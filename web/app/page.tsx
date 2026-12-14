import Link from "next/link";

const CATEGORIES = [
  { id: "sports", name: "Sports Venues", desc: "Futsal, Badminton, Pickleball" },
  { id: "barber", name: "Barbershops", desc: "Haircuts, Shaves, Grooming" },
  { id: "gaming", name: "Gaming Centres", desc: "PC Arenas, PS5 Lounges" },
  { id: "salon", name: "Salons", desc: "Hair, Nails, Spa Treatments" },
];

const FEATURED_VENUES = [
  {
    name: "Arena Futsal Cheras",
    category: "Sports",
    area: "Cheras, KL",
    price: "From RM 90/hr",
    rating: "4.9",
  },
  {
    name: "Kingsman Barber KL",
    category: "Barber",
    area: "Bangsar, KL",
    price: "From RM 45",
    rating: "4.8",
  },
  {
    name: "Respawn Gaming Cyberjaya",
    category: "Gaming",
    area: "Cyberjaya",
    price: "From RM 12/hr",
    rating: "4.9",
  },
];

export default function PublicHomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="text-xl font-bold tracking-tight">
            BookItLah
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/portal/pos" className="text-muted-foreground hover:text-foreground">
              Counter POS
            </Link>
            <Link
              href="/auth/login"
              className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground"
            >
              Owner Login
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 space-y-14">
        <section className="text-center max-w-2xl mx-auto space-y-5">
          <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            Malaysia Bookings &amp; DuitNow Deposits
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Book courts, barbers, gaming &amp; salons in seconds.
          </h1>
          <p className="text-muted-foreground text-base">
            Instant slot confirmation, WhatsApp tickets, and DuitNow QR deposits across Malaysia.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <input
              type="text"
              placeholder='Try "futsal tonight Cheras" or "barber Bangsar"...'
              className="flex-1 rounded-lg border bg-card px-4 py-3 text-sm"
            />
            <Link
              href="/auth/login"
              className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground text-center"
            >
              Find Slots
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Browse by Category</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORIES.map((cat) => (
              <div key={cat.id} className="rounded-xl border bg-card p-5 space-y-1">
                <div className="font-semibold">{cat.name}</div>
                <div className="text-xs text-muted-foreground">{cat.desc}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Featured Venues</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {FEATURED_VENUES.map((v) => (
              <div key={v.name} className="rounded-xl border bg-card p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{v.category}</span>
                  <span>Rating {v.rating}</span>
                </div>
                <div>
                  <div className="font-semibold text-base">{v.name}</div>
                  <div className="text-xs text-muted-foreground">{v.area}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t text-sm">
                  <span className="font-semibold text-primary">{v.price}</span>
                  <Link href="/auth/login" className="text-xs font-medium underline">
                    Book Now
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
