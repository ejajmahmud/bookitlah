"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CalendarCheck, CheckCircle2, Clock, MapPin, QrCode } from "lucide-react";

const SLOTS = ["18:00", "19:00", "20:00", "21:00", "22:00"];

export default function VenueBookingPage() {
  const [selectedSlot, setSelectedSlot] = useState<string>("20:00");
  const [confirmed, setConfirmed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <header className="border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/explore" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <ArrowLeft className="w-4 h-4" /> Back to Explore
          </Link>
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-white">
            <QrCode className="w-5 h-5 text-blue-400" /> BookItLah
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Instant Slot Booking</h1>
          <p className="inline-flex items-center gap-1.5 text-sm text-slate-300">
            <MapPin className="w-4 h-4 text-blue-400" /> Kuala Lumpur &amp; Selangor - Atomic Slot Lock Enabled
          </p>
        </div>

        {confirmed ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-6 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-lg">
              <CheckCircle2 className="w-5 h-5" /> Slot Reserved ({selectedSlot})
            </div>
            <p className="text-sm text-slate-300">
              DuitNow QR deposit link and WhatsApp ticket are ready.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-6">
            <div className="space-y-3">
              <h2 className="font-semibold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" /> Choose Tonight&apos;s Time Slot
              </h2>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                {SLOTS.map((slot) => (
                  <button
                    key={slot}
                    onClick={() => setSelectedSlot(slot)}
                    className={`rounded-lg border py-2.5 text-sm font-semibold ${
                      selectedSlot === slot
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-800">
              <div>
                <div className="text-xs text-slate-400">DuitNow Deposit</div>
                <div className="text-xl font-bold text-white">RM 30.00</div>
              </div>
              <button
                onClick={() => setConfirmed(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-6 py-3 text-sm font-semibold text-white"
              >
                <CalendarCheck className="w-4 h-4" /> Confirm &amp; Pay Deposit
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
