import Link from "next/link";
import { Check, QrCode } from "lucide-react";

const PLANS = [
  {
    name: "Starter",
    price: "RM 149/mo",
    desc: "For single-outlet barbershops & salons",
    features: ["Online Booking Page", "DuitNow QR & FPX Deposits", "Counter POS", "Up to 5 Staff"],
  },
  {
    name: "Pro",
    price: "RM 299/mo",
    desc: "For futsal, badminton & gaming centres",
    features: ["Everything in Starter", "WhatsApp Bot & Reminders", "Smart Peak Pricing", "LHDN MyInvois e-Invoice"],
    popular: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    desc: "Multi-branch chains & franchises",
    features: ["Unlimited Branches", "Zylax HQ Analytics", "Dedicated SLA", "Custom Integrations"],
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <header className="border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold text-white">
            <QrCode className="w-5 h-5 text-blue-400" /> BookItLah
          </Link>
          <Link href="/auth/login" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            Owner Login
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-14 space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl font-bold text-white">Simple SaaS Pricing for Malaysian Venues</h1>
          <p className="text-slate-400 text-sm sm:text-base">
            Start with a 14-day free trial. No setup fees.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl border p-6 space-y-6 ${
                plan.popular ? "border-blue-500 bg-slate-900" : "border-slate-800 bg-slate-900/60"
              }`}
            >
              <div>
                <div className="text-lg font-bold text-white">{plan.name}</div>
                <div className="text-xs text-slate-400 mt-1">{plan.desc}</div>
                <div className="text-3xl font-extrabold text-white mt-4">{plan.price}</div>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/auth/login"
                className="block text-center rounded-lg bg-blue-600 hover:bg-blue-500 py-2.5 text-sm font-semibold text-white"
              >
                Start Free Trial
              </Link>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
