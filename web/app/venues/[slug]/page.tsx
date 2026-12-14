"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CalendarCheck, CheckCircle2, Clock, MapPin, QrCode, Star } from "lucide-react";
import { VENUES } from "@/lib/data/venues";

export default function VenueBookingPage() {
  const params = useParams<{ slug: string }>();
  const venue = VENUES.find((v) => v.slug === params?.slug) ?? VENUES[0];
  const [selectedSlot, setSelectedSlot] = useState<string>(venue.slots[0] ?? "20:00");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const handlePay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/hitpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountMyr: venue.depositMyr,
          venueName: venue.name,
          slot: selectedSlot,
        }),
      });
      const data = await res.json();
      if (data.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? "Unable to start HitPay checkout");
    } catch {
      setError("Network error starting HitPay checkout");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-zinc-600 hover:text-zinc-950 font-medium">
            <ArrowLeft className="w-4 h-4" /> Back to Explore
          </Link>
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl overflow-hidden border border-zinc-200 aspect-[16/10] bg-zinc-100">
              <img src={venue.image} alt={venue.name} className="w-full h-full object-cover" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-semibold text-zinc-800">{venue.categoryLabel}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-zinc-800">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {venue.rating} ({venue.reviews} reviews)
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-zinc-950">{venue.name}</h1>
              <p className="inline-flex items-center gap-1.5 text-sm text-zinc-500">
                <MapPin className="w-4 h-4" /> {venue.area}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {venue.amenities.map((a) => (
                <span key={a} className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700">
                  {a}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            {confirmed ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 font-bold text-lg">
                  <CheckCircle2 className="w-5 h-5" /> Slot Reserved ({selectedSlot})
                </div>
                <p className="text-sm text-emerald-800">
                  DuitNow QR deposit (RM {venue.depositMyr}.00) and WhatsApp ticket are ready for {venue.name}.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-6 shadow-sm">
                <div className="flex items-baseline justify-between border-b border-zinc-100 pb-4">
                  <span className="text-2xl font-bold text-zinc-950">{venue.price}</span>
                  <span className="text-xs font-medium text-zinc-500">Deposit RM {venue.depositMyr}</span>
                </div>

                <div className="space-y-3">
                  <h2 className="font-semibold text-sm text-zinc-950 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-zinc-700" /> Choose Time Slot
                  </h2>
                  <div className="grid grid-cols-3 gap-2.5">
                    {venue.slots.map((slot) => (
                      <button
                        key={slot}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-lg border py-2.5 text-xs font-semibold transition-colors ${
                          selectedSlot === slot
                            ? "border-zinc-950 bg-zinc-950 text-white"
                            : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
                <button
                  onClick={handlePay}
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 px-6 py-3 text-sm font-semibold text-white transition-colors disabled:opacity-60"
                >
                  <CalendarCheck className="w-4 h-4" />{" "}
                  {loading ? "Redirecting to HitPay..." : `Confirm & Pay RM ${venue.depositMyr}`}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
