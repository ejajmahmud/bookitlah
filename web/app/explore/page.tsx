"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, MapPin, QrCode, Search, Star } from "lucide-react";
import { VENUES } from "@/lib/data/venues";

function ExploreContent() {
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "all");

  const filtered = VENUES.filter((v) => {
    const matchCat = category === "all" || v.category === category;
    const matchQ =
      !query.trim() ||
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.area.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <header className="border-b border-zinc-200 bg-white sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
          <Link href="/auth/login" className="rounded-lg bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-semibold text-white">
            Owner Login
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950">Explore Venues ({filtered.length})</h1>
            <p className="text-sm text-zinc-500 mt-1">Real-time slots across Kuala Lumpur, Selangor, and beyond.</p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search area or venue..."
              className="w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-4 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["all", "sports", "barber", "gaming", "salon"].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors ${
                category === cat
                  ? "bg-zinc-950 text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((v) => (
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
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {v.rating}
                </div>
              </div>
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-base text-zinc-950">{v.name}</div>
                    <div className="inline-flex items-center gap-1 text-xs text-zinc-500 mt-0.5">
                      <MapPin className="w-3.5 h-3.5" /> {v.area}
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
      </main>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ExploreContent />
    </Suspense>
  );
}
