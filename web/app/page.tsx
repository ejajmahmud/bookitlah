import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Gamepad2,
  MapPin,
  MessageCircle,
  QrCode,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";

const CATEGORIES = [
  { id: "sports", name: "Sports Venues", desc: "Futsal, Badminton, Pickleball", Icon: Trophy },
  { id: "barber", name: "Barbershops", desc: "Haircuts, Shaves, Grooming", Icon: Scissors },
  { id: "gaming", name: "Gaming Centres", desc: "PC Arenas, PS5 Lounges", Icon: Gamepad2 },
  { id: "salon", name: "Salons", desc: "Hair, Nails, Spa Treatments", Icon: Sparkles },
];

const FEATURED_VENUES = [
  {
    slug: "arena-futsal-cheras",
    name: "Arena Futsal Cheras",
    category: "Sports",
    area: "Cheras, KL",
    price: "From RM 90/hr",
    rating: "4.9",
    bg: "/assets/images/user-grid/user-grid-bg2.png",
  },
  {
    slug: "kingsman-barber-kl",
    name: "Kingsman Barber KL",
    category: "Barber",
    area: "Bangsar, KL",
    price: "From RM 45",
    rating: "4.8",
    bg: "/assets/images/user-grid/user-grid-bg3.png",
  },
  {
    slug: "respawn-gaming-cyberjaya",
    name: "Respawn Gaming Cyberjaya",
    category: "Gaming",
    area: "Cyberjaya",
    price: "From RM 12/hr",
    rating: "4.9",
    bg: "/assets/images/user-grid/user-grid-bg4.png",
  },
];

export default function PublicHomePage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
            <QrCode className="w-5 h-5 text-blue-400" />
            <span>BookItLah</span>
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/explore" className="text-slate-300 hover:text-white font-medium">
              Explore
            </Link>
            <Link href="/pricing" className="text-slate-300 hover:text-white font-medium">
              For Business
            </Link>
            <Link href="/portal/pos" className="hidden sm:inline text-slate-300 hover:text-white font-medium">
              Counter POS
            </Link>
            <Link
              href="/auth/login"
              className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 font-semibold text-white transition-colors"
            >
              Owner Login
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section with Background Image + Dark Overlay */}
      <section
        className="relative bg-cover bg-center border-b border-slate-800"
        style={{ backgroundImage: "url('/assets/images/user-grid/user-grid-bg1.png')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/80 to-slate-950" />
        <div className="relative max-w-6xl mx-auto px-4 py-20 text-center space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 border border-blue-400/30 px-3.5 py-1 text-xs font-semibold text-blue-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            Malaysia Bookings &amp; DuitNow Deposits
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-3xl mx-auto">
            Book courts, barbers, gaming &amp; salons in seconds.
          </h1>
          <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto">
            Instant slot confirmation, WhatsApp tickets, and DuitNow QR deposits across Malaysia.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 max-w-xl mx-auto pt-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder='Try "futsal tonight Cheras" or "barber Bangsar"...'
                className="w-full rounded-lg border border-slate-700 bg-slate-900/90 pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-400"
              />
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-6 py-3 text-sm font-semibold text-white transition-colors"
            >
              <span>Find Slots</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 pt-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-blue-400" /> DuitNow QR &amp; FPX
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-blue-400" /> WhatsApp Tickets
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-blue-400" /> Atomic Slot Lock
            </span>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 py-14 space-y-16">
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-white">Browse by Category</h2>
            <Link href="/explore" className="text-sm text-blue-400 hover:text-blue-300 font-medium">
              View all venues
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORIES.map(({ id, name, desc, Icon }) => (
              <Link
                key={id}
                href={`/explore?category=${id}`}
                className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-3 hover:border-blue-500 transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-white">{name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="text-2xl font-bold text-white">Featured Venues</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {FEATURED_VENUES.map((v) => (
              <Link
                key={v.slug}
                href={`/venues/${v.slug}`}
                className="group relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900 flex flex-col justify-between min-h-[220px]"
              >
                <div
                  className="absolute inset-0 bg-cover bg-center opacity-35 group-hover:scale-105 transition-transform duration-300"
                  style={{ backgroundImage: `url('${v.bg}')` }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/40" />
                <div className="relative p-5 flex items-center justify-between text-xs">
                  <span className="rounded-full bg-slate-800/90 px-2.5 py-1 font-medium text-slate-200">
                    {v.category}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {v.rating}
                  </span>
                </div>
                <div className="relative p-5 space-y-3">
                  <div>
                    <div className="font-bold text-lg text-white">{v.name}</div>
                    <div className="inline-flex items-center gap-1 text-xs text-slate-300 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-400" />
                      {v.area}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-sm">
                    <span className="font-semibold text-blue-400">{v.price}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                      Book Now <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Business Owner CTA Banner with Background Overlay */}
        <section
          className="relative overflow-hidden rounded-2xl border border-slate-800 bg-cover bg-center p-8 sm:p-10"
          style={{ backgroundImage: "url('/assets/images/user-grid/user-grid-bg5.png')" }}
        >
          <div className="absolute inset-0 bg-slate-950/85" />
          <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl font-bold text-white">Run your venue on BookItLah</h2>
              <p className="text-sm text-slate-300">
                Counter POS, staff commissions, WhatsApp bot, DuitNow QR deposits, and LHDN MyInvois in one platform.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/pricing"
                className="rounded-lg bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white"
              >
                View SaaS Plans
              </Link>
              <Link
                href="/portal/pos"
                className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Try Counter POS
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
