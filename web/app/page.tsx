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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
            <QrCode className="w-5 h-5 text-blue-600" />
            <span>BookItLah</span>
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/explore" className="text-slate-600 hover:text-slate-900 font-medium">
              Explore
            </Link>
            <Link href="/pricing" className="text-slate-600 hover:text-slate-900 font-medium">
              For Business
            </Link>
            <Link href="/portal/pos" className="hidden sm:inline text-slate-600 hover:text-slate-900 font-medium">
              Counter POS
            </Link>
            <Link
              href="/auth/login"
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 font-semibold text-white transition-colors"
            >
              Owner Login
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section with Background Image + Light Overlay */}
      <section
        className="relative bg-cover bg-center border-b border-slate-200"
        style={{ backgroundImage: "url('/assets/images/user-grid/user-grid-bg1.png')" }}
      >
        <div className="absolute inset-0 bg-white/85 backdrop-blur-[2px]" />
        <div className="relative max-w-6xl mx-auto px-4 py-20 text-center space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3.5 py-1 text-xs font-semibold text-blue-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            Malaysia Bookings &amp; DuitNow Deposits
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 max-w-3xl mx-auto">
            Book courts, barbers, gaming &amp; salons in seconds.
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-2xl mx-auto">
            Instant slot confirmation, WhatsApp tickets, and DuitNow QR deposits across Malaysia.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 max-w-xl mx-auto pt-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder='Try "futsal tonight Cheras" or "barber Bangsar"...'
                className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm"
              />
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              <span>Find Slots</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 pt-3 text-xs text-slate-600 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-blue-600" /> DuitNow QR &amp; FPX
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-blue-600" /> WhatsApp Tickets
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-blue-600" /> Atomic Slot Lock
            </span>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 py-14 space-y-16">
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-slate-900">Browse by Category</h2>
            <Link href="/explore" className="text-sm text-blue-600 hover:text-blue-700 font-semibold">
              View all venues
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORIES.map(({ id, name, desc, Icon }) => (
              <Link
                key={id}
                href={`/explore?category=${id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 hover:border-blue-500 shadow-sm transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-slate-900">{name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="text-2xl font-bold text-slate-900">Featured Venues</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {FEATURED_VENUES.map((v) => (
              <Link
                key={v.slug}
                href={`/venues/${v.slug}`}
                className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm flex flex-col justify-between min-h-[220px]"
              >
                <div
                  className="absolute inset-0 bg-cover bg-center opacity-15 group-hover:scale-105 transition-transform duration-300"
                  style={{ backgroundImage: `url('${v.bg}')` }}
                />
                <div className="relative p-5 flex items-center justify-between text-xs">
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 font-semibold text-slate-700">
                    {v.category}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {v.rating}
                  </span>
                </div>
                <div className="relative p-5 space-y-3 bg-gradient-to-t from-white via-white/95 to-transparent">
                  <div>
                    <div className="font-bold text-lg text-slate-900">{v.name}</div>
                    <div className="inline-flex items-center gap-1 text-xs text-slate-600 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      {v.area}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-sm">
                    <span className="font-bold text-blue-600">{v.price}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                      Book Now <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Business Owner CTA Banner with Light Overlay */}
        <section
          className="relative overflow-hidden rounded-2xl border border-slate-200 bg-cover bg-center p-8 sm:p-10 shadow-sm"
          style={{ backgroundImage: "url('/assets/images/user-grid/user-grid-bg5.png')" }}
        >
          <div className="absolute inset-0 bg-white/90" />
          <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl font-bold text-slate-900">Run your venue on BookItLah</h2>
              <p className="text-sm text-slate-600">
                Counter POS, staff commissions, WhatsApp bot, DuitNow QR deposits, and LHDN MyInvois in one platform.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/pricing"
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white"
              >
                View SaaS Plans
              </Link>
              <Link
                href="/portal/pos"
                className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-900"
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
