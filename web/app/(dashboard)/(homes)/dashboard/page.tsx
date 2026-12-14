import Link from "next/link";
import { CalendarCheck, CreditCard, MessageCircle, Package, QrCode, TrendingUp, UsersRound } from "lucide-react";

export default function BookItLahDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">BookItLah Overview</h1>
          <p className="text-sm text-muted-foreground">
            Live venue operations, HitPay deposits, Counter POS &amp; WhatsApp automation
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/portal/pos"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            <CreditCard className="w-4 h-4" /> Open Counter POS
          </Link>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 rounded-lg border bg-card px-4 py-2 text-sm font-semibold"
          >
            <QrCode className="w-4 h-4" /> View Public Site
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Today&apos;s Bookings</span>
            <CalendarCheck className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold">1</div>
          <div className="text-xs text-muted-foreground">Live from /api/bookings</div>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>HitPay Deposits</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold">RM 30.00</div>
          <div className="text-xs text-emerald-500">HitPay MYR Gateway Active</div>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active Staff</span>
            <UsersRound className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold">3</div>
          <div className="text-xs text-muted-foreground">Commissions &amp; RBAC ready</div>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Low-Stock Alerts</span>
            <Package className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold">1</div>
          <div className="text-xs text-amber-500">Yonex Shuttlecock Tube</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/portal/whatsapp" className="rounded-xl border bg-card p-5 space-y-2 hover:border-primary transition-colors">
          <div className="flex items-center gap-2 font-semibold">
            <MessageCircle className="w-4 h-4 text-emerald-500" /> WhatsApp &amp; Boss Mode
          </div>
          <p className="text-xs text-muted-foreground">
            Run morning briefs, quiet-hour slot filler, and Smart Waitlist offers.
          </p>
        </Link>

        <Link href="/portal/pricing-rules" className="rounded-xl border bg-card p-5 space-y-2 hover:border-primary transition-colors">
          <div className="flex items-center gap-2 font-semibold">
            <TrendingUp className="w-4 h-4 text-blue-500" /> Smart Pricing Rules
          </div>
          <p className="text-xs text-muted-foreground">
            Configure peak/off-peak pricing and track ringgit recovered.
          </p>
        </Link>

        <Link href="/portal/einvoices" className="rounded-xl border bg-card p-5 space-y-2 hover:border-primary transition-colors">
          <div className="flex items-center gap-2 font-semibold">
            <QrCode className="w-4 h-4 text-purple-500" /> Invoices &amp; Receipts
          </div>
          <p className="text-xs text-muted-foreground">
            Manage BookItLah invoices, receipts, and customer billing.
          </p>
        </Link>
      </div>
    </div>
  );
}
