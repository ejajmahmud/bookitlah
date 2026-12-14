"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Mail, MessageCircle, QrCode } from "lucide-react";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
          <Link href="/pricing" className="text-xs font-semibold uppercase tracking-wider text-zinc-600 hover:text-zinc-950">
            Pricing
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 md:grid-cols-2 gap-12">
        <div className="space-y-4">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950">Onboard your venue</h1>
          <p className="text-sm text-zinc-600">
            Need help migrating your courts, chairs, or LHDN MyInvois setup? Our Zylax team will get you live in 24 hours.
          </p>
          <div className="space-y-3 pt-4 text-sm text-zinc-700">
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-zinc-950" /> hello@bookitlah.my
            </div>
            <div className="flex items-center gap-2.5">
              <MessageCircle className="w-4 h-4 text-zinc-950" /> WhatsApp Support (9 AM - 9 PM MYT)
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 p-6 bg-zinc-50">
          {sent ? (
            <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" /> Request received! We&apos;ll reach out shortly.
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
              className="space-y-4"
            >
              <input
                required
                placeholder="Business Name (e.g. Arena Futsal Cheras)"
                className="w-full rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Work Email"
                className="w-full rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm"
              />
              <textarea
                rows={3}
                placeholder="Tell us about your venue..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-zinc-950 hover:bg-zinc-800 py-2.5 text-sm font-semibold text-white"
              >
                Request Onboarding
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
