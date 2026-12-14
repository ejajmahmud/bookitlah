import Link from "next/link";
import { Building2, QrCode, ShieldCheck, Zap } from "lucide-react";

export default function AboutPage() {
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
          <Link href="/explore" className="text-xs font-semibold uppercase tracking-wider text-zinc-600 hover:text-zinc-950">
            Explore Venues
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Zylax Technologies</div>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-950">
            Built for Malaysian venues, barbers, gaming centres &amp; salons.
          </h1>
          <p className="text-zinc-600 text-base leading-relaxed">
            BookItLah unifies online slot booking, DuitNow QR deposits, WhatsApp automation, Counter POS, and built-in invoicing into one fast, multi-tenant SaaS.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-zinc-200 p-6 space-y-3">
            <Zap className="w-5 h-5 text-zinc-950" />
            <h2 className="font-bold text-base">Zero Double-Bookings</h2>
            <p className="text-sm text-zinc-500">Database-level atomic slot locking across web, WhatsApp, and Counter POS.</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 p-6 space-y-3">
            <ShieldCheck className="w-5 h-5 text-zinc-950" />
            <h2 className="font-bold text-base">Tenant-Isolated Security</h2>
            <p className="text-sm text-zinc-500">PostgreSQL Row-Level Security and immutable audit logs per business.</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 p-6 space-y-3">
            <Building2 className="w-5 h-5 text-zinc-950" />
            <h2 className="font-bold text-base">Built-in Invoicing</h2>
            <p className="text-sm text-zinc-500">Automated receipts, PDF invoices, and customer billing built in.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
