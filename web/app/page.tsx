"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Gamepad2,
  MapPin,
  MessageCircle,
  QrCode,
  Scissors,
  Search,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import { VENUES } from "@/lib/data/venues";

const CATEGORIES = [
  { id: "sports", name: "Sports Venues", desc: "Futsal, Badminton, Pickleball", count: "42 venues", Icon: Trophy },
  { id: "barber", name: "Barbershops", desc: "Haircuts, Shaves, Grooming", count: "28 venues", Icon: Scissors },
  { id: "gaming", name: "Gaming Centres", desc: "PC Arenas, PS5 Lounges", count: "19 venues", Icon: Gamepad2 },
  { id: "salon", name: "Salons", desc: "Hair, Nails, Spa Treatments", count: "34 venues", Icon: Sparkles },
];

const FEATURED_VENUES = VENUES.slice(0, 6);

export default function PublicHomePage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");

  const handleSearch = () => {
    const params = new URLSearchParams();
    const combined = [query.trim(), area.trim()].filter(Boolean).join(" ");
    if (combined) params.set("q", combined);
    router.push(`/explore${params.toString() ? `?${params.toString()}` : ""}`);
  };

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <header className="border-b border-zinc-200 bg-white/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold uppercase tracking-wider text-zinc-600">
            <Link href="/explore?category=sports" className="hover:text-zinc-950 transition-colors">Sports</Link>
            <Link href="/explore?category=barber" className="hover:text-zinc-950 transition-colors">Barbershops</Link>
            <Link href="/explore?category=gaming" className="hover:text-zinc-950 transition-colors">Gaming</Link>
            <Link href="/pricing" className="hover:text-zinc-950 transition-colors">For Business</Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/portal/pos"
              className="hidden sm:inline-flex items-center rounded-lg px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors"
            >
              Counter POS
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex items-center rounded-lg bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              Owner Login
            </Link>
          </div>
        </div>
      </header>

      {/* Split Architectural Hero */}
      <section className="border-b border-zinc-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Malaysia&apos;s Instant Venue &amp; Service Booking
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-zinc-950 leading-[1.08]">
              Reserve courts, chairs &amp; stations in seconds.
            </h1>
            <p className="text-zinc-600 text-base sm:text-lg max-w-xl leading-relaxed">
              Real-time availability, DuitNow QR deposits, and instant WhatsApp tickets across Kuala Lumpur, Selangor, and beyond.
            </p>

            {/* Interactive Segmented Search Bar */}
            <div className="rounded-xl border border-zinc-200 bg-white p-2 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-2xl">
              <div className="flex items-center gap-2.5 px-3 py-2 flex-1 border-b sm:border-b-0 sm:border-r border-zinc-200">
                <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  placeholder="Futsal, barber, gaming..."
                  className="w-full text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none bg-transparent"
                />
              </div>
              <div className="flex items-center gap-2.5 px-3 py-2 flex-1 border-b sm:border-b-0 sm:border-r border-zinc-200">
                <MapPin className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  placeholder="Cheras, Bangsar, Cyberjaya"
                  className="w-full text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none bg-transparent"
                />
              </div>
              <div className="flex items-center gap-2.5 px-3 py-2">
                <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
                <span className="text-sm text-zinc-700 font-medium whitespace-nowrap">Tonight</span>
              </div>
              <button
                onClick={handleSearch}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span>Search</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-zinc-500 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-zinc-900" /> DuitNow QR &amp; FPX
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-zinc-900" /> WhatsApp Tickets
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden border border-zinc-200 aspect-[4/3] lg:aspect-[4/4.2] bg-zinc-100">
              <img src="/images/venues/futsal.jpg" alt="BookItLah featured venue" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/75 via-zinc-950/15 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-white/95 backdrop-blur p-4 border border-white/40 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Next Available</div>
                  <div className="text-sm font-bold text-zinc-950 mt-0.5">Arena Futsal Cheras - 8:00 PM</div>
                </div>
                <Link
                  href="/venues/arena-futsal-cheras"
                  className="rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Book
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-20">
        {/* Categories */}
        <section className="space-y-6">
          <div className="flex items-end justify-between border-b border-zinc-200 pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950">Browse by Category</h2>
              <p className="text-sm text-zinc-500 mt-1">Curated venues with instant slot confirmation</p>
            </div>
            <Link href="/explore" className="text-xs font-semibold uppercase tracking-wider text-zinc-950 hover:underline">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORIES.map(({ id, name, desc, count, Icon }) => (
              <Link
                key={id}
                href={`/explore?category=${id}`}
                className="group rounded-xl border border-zinc-200 bg-white p-5 space-y-4 hover:border-zinc-950 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center group-hover:bg-zinc-950 group-hover:text-white transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium text-zinc-500">{count}</span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-950 flex items-center justify-between">
                    <span>{name}</span>
                    <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-950" />
                  </div>
                  <div className="text-xs text-zinc-500 mt-1">{desc}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Featured Venues */}
        <section className="space-y-6">
          <div className="flex items-end justify-between border-b border-zinc-200 pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950">Featured Venues</h2>
              <p className="text-sm text-zinc-500 mt-1">Top-rated spots ready for tonight</p>
            </div>
            <Link href="/explore" className="text-xs font-semibold uppercase tracking-wider text-zinc-950 hover:underline">
              Explore all 12
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURED_VENUES.map((v) => (
              <Link
                key={v.slug}
                href={`/venues/${v.slug}`}
                className="group rounded-2xl border border-zinc-200 bg-white overflow-hidden hover:border-zinc-950 transition-colors"
              >
                <div className="relative aspect-[16/10] bg-zinc-100 overflow-hidden">
                  <img
                    src={v.image}
                    alt={v.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-zinc-900">
                    {v.categoryLabel}
                  </div>
                  <div className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-zinc-900 inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {v.rating}
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base text-zinc-950">{v.name}</h3>
                      <div className="inline-flex items-center gap-1 text-xs text-zinc-500 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" />
                        {v.area}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-950 shrink-0 mt-1" />
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-zinc-100 text-xs">
                    <span className="text-zinc-500 font-medium">{v.nextSlot}</span>
                    <span className="font-bold text-sm text-zinc-950">{v.price}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-8 sm:p-10 space-y-8">
          <div className="max-w-xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">How It Works</div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950 mt-1">From search to court in 3 steps</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl bg-white border border-zinc-200 p-5 space-y-2">
              <div className="text-xs font-bold text-zinc-400">01</div>
              <div className="font-bold text-zinc-950">Pick your live slot</div>
              <p className="text-xs text-zinc-500">Filter by sport, barber, gaming, or salon across KL &amp; Selangor.</p>
            </div>
            <div className="rounded-xl bg-white border border-zinc-200 p-5 space-y-2">
              <div className="text-xs font-bold text-zinc-400">02</div>
              <div className="font-bold text-zinc-950">Pay DuitNow QR / FPX</div>
              <p className="text-xs text-zinc-500">Lock your slot atomically via HitPay with instant deposit confirmation.</p>
            </div>
            <div className="rounded-xl bg-white border border-zinc-200 p-5 space-y-2">
              <div className="text-xs font-bold text-zinc-400">03</div>
              <div className="font-bold text-zinc-950">Check in via WhatsApp</div>
              <p className="text-xs text-zinc-500">Receive your QR ticket on WhatsApp and scan at Counter POS.</p>
            </div>
          </div>
        </section>

        {/* Business Owner Banner */}
        <section className="rounded-2xl border border-zinc-950 bg-zinc-950 text-white p-8 sm:p-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> For Malaysian Venue Owners
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Run your entire venue on BookItLah</h2>
            <p className="text-sm text-zinc-200">
              Counter POS, staff commissions, WhatsApp Boss Mode, DuitNow QR deposits, and built-in invoicing in one platform.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/pricing"
              className="rounded-lg bg-white hover:bg-zinc-100 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors"
            >
              View SaaS Plans
            </Link>
            <Link
              href="/portal/pos"
              className="rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Try Counter POS
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-zinc-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="font-semibold text-zinc-950">BookItLah by Zylax Technologies</div>
          <div className="flex flex-wrap gap-6">
            <Link href="/explore" className="hover:text-zinc-950">Explore</Link>
            <Link href="/pricing" className="hover:text-zinc-950">Pricing</Link>
            <Link href="/about" className="hover:text-zinc-950">About</Link>
            <Link href="/contact" className="hover:text-zinc-950">Contact</Link>
            <Link href="/auth/login" className="hover:text-zinc-950">Owner Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
