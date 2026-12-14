"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, MapPin, QrCode, Search, Star } from "lucide-react";

const VENUES = [
  { slug: "arena-futsal-cheras", name: "Arena Futsal Cheras", category: "sports", area: "Cheras, KL", price: "RM 90/hr", rating: "4.9" },
  { slug: "kingsman-barber-kl", name: "Kingsman Barber KL", category: "barber", area: "Bangsar, KL", price: "RM 45", rating: "4.8" },
  { slug: "respawn-gaming-cyberjaya", name: "Respawn Gaming Cyberjaya", category: "gaming", area: "Cyberjaya", price: "RM 12/hr", rating: "4.9" },
  { slug: "luxe-salon-mont-kiara", name: "Luxe Salon Mont Kiara", category: "salon", area: "Mont Kiara, KL", price: "RM 120", rating: "4.7" },
];

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const filtered = VENUES.filter((v) => {
    const matchCat = category === "all" || v.category === category;
    const matchQ =
      !query.trim() ||
      v.name.toLowerCase().includes(query.toLowerCase()) ||
      v.area.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <QrCode className="w-5 h-5 text-blue-600" />
            <span>BookItLah</span>
          </Link>
          <Link href="/auth/login" className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-semibold text-white">
            Owner Login
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Explore Venues</h1>
            <p className="text-sm text-slate-600">Book courts, barbershops, gaming centres &amp; salons across Malaysia.</p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search area or venue..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {["all", "sports", "barber", "gaming", "salon"].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wide ${
                category === cat
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-slate-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((v) => (
            <Link
              key={v.slug}
              href={`/venues/${v.slug}`}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 hover:border-blue-500 shadow-sm transition-colors"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="uppercase font-semibold text-blue-600">{v.category}</span>
                <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> {v.rating}
                </span>
              </div>
              <div>
                <div className="font-bold text-lg text-slate-900">{v.name}</div>
                <div className="inline-flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" /> {v.area}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-sm">
                <span className="font-bold text-slate-900">{v.price}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                  Select Slot <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
