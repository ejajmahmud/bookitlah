import Link from "next/link";
import { ArrowRight, CheckCircle2, MessageCircle, QrCode } from "lucide-react";

export default function CheckoutSuccessPage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950 flex flex-col">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
          <Link href="/explore" className="text-xs font-semibold uppercase tracking-wider text-zinc-600 hover:text-zinc-950">
            Explore Venues
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full rounded-2xl border border-zinc-200 bg-white p-8 text-center space-y-6 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Payment Confirmed</h1>
            <p className="text-sm text-zinc-600">
              Your HitPay deposit is confirmed and your slot is locked. Your WhatsApp booking ticket is on its way.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 flex items-center justify-center gap-2">
            <MessageCircle className="w-4 h-4 text-zinc-950" />
            <span>Check WhatsApp for your QR check-in pass</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/explore"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <span>Book Another</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              className="flex-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 px-4 py-2.5 text-sm font-semibold text-zinc-950"
            >
              Back Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
