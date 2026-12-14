"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Minus, QrCode, ShieldCheck } from "lucide-react";

const PLANS = [
  {
    name: "Starter",
    monthly: 149,
    annual: 119,
    desc: "For single-outlet barbershops & salons",
    cta: "Start 14-day trial",
    popular: false,
    features: [
      "Public booking page & slug",
      "DuitNow QR & FPX deposits",
      "Counter POS & walk-in check-in",
      "Up to 5 staff accounts",
    ],
  },
  {
    name: "Pro",
    monthly: 299,
    annual: 239,
    desc: "For futsal, badminton & gaming centres",
    cta: "Start 14-day trial",
    popular: true,
    features: [
      "Everything in Starter",
      "WhatsApp Bot & Boss on WhatsApp",
      "Smart peak & off-peak pricing",
      "Built-in Invoicing & Receipts",
      "Unlimited staff & commissions",
    ],
  },
  {
    name: "Enterprise",
    monthly: null,
    annual: null,
    desc: "Multi-branch chains & franchises",
    cta: "Contact Zylax Sales",
    popular: false,
    features: [
      "Unlimited branches & courts",
      "Zylax HQ multi-outlet analytics",
      "Custom API & webhook SLA",
      "Dedicated onboarding manager",
    ],
  },
];

const COMPARISON = [
  { feature: "Online Booking & Slot Lock", starter: true, pro: true, ent: true },
  { feature: "DuitNow QR & FPX Deposits", starter: true, pro: true, ent: true },
  { feature: "Counter POS & Inventory", starter: true, pro: true, ent: true },
  { feature: "WhatsApp Bot & Reminders", starter: false, pro: true, ent: true },
  { feature: "Built-in Invoicing & Receipts", starter: false, pro: true, ent: true },
  { feature: "Zylax HQ Multi-Branch", starter: false, pro: false, ent: true },
];

export default function PricingPage() {
  const [annual, setAnnual] = useState(true);

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <header className="border-b border-zinc-200 bg-white/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-zinc-950">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <span>BookIt<span className="text-blue-600">Lah</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold uppercase tracking-wider text-zinc-600">
            <Link href="/explore" className="hover:text-zinc-950">Explore</Link>
            <Link href="/pricing" className="text-zinc-950">Pricing</Link>
            <Link href="/about" className="hover:text-zinc-950">About</Link>
            <Link href="/contact" className="hover:text-zinc-950">Contact</Link>
          </nav>
          <Link href="/auth/login" className="rounded-lg bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-semibold text-white">
            Owner Login
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-20">
        {/* Hero + Billing Toggle */}
        <section className="text-center max-w-2xl mx-auto space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-700">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Transparent MYR Pricing
          </span>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-950">
            Plans built for Malaysian venues.
          </h1>
          <p className="text-zinc-500 text-base">
            Start with a 14-day free trial. No setup fees, cancel anytime.
          </p>

          <div className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 p-1">
            <button
              onClick={() => setAnnual(false)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                !annual ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setAnnual(true)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                annual ? "bg-zinc-950 text-white shadow-sm" : "text-zinc-600"
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </section>

        {/* 3-Tier Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan) => {
            const price = plan.monthly === null ? "Custom" : `RM ${annual ? plan.annual : plan.monthly}`;
            return (
              <div
                key={plan.name}
                className={`rounded-2xl border p-8 flex flex-col justify-between space-y-8 ${
                  plan.popular
                    ? "border-zinc-950 bg-zinc-950 text-white shadow-lg"
                    : "border-zinc-200 bg-white text-zinc-950"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold">{plan.name}</span>
                    {plan.popular && (
                      <span className="rounded-full bg-white text-zinc-950 px-2.5 py-0.5 text-[11px] font-bold uppercase">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className={`text-xs ${plan.popular ? "text-zinc-300" : "text-zinc-500"}`}>{plan.desc}</p>
                  <div className="pt-2 flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold tracking-tight">{price}</span>
                    {plan.monthly !== null && (
                      <span className={`text-xs ${plan.popular ? "text-zinc-400" : "text-zinc-500"}`}>/month</span>
                    )}
                  </div>
                  <ul className="space-y-3 pt-4 border-t border-zinc-800/20 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2.5">
                        <Check className={`w-4 h-4 shrink-0 ${plan.popular ? "text-emerald-400" : "text-zinc-950"}`} />
                        <span className={plan.popular ? "text-zinc-200" : "text-zinc-700"}>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.monthly === null ? "/contact" : "/auth/login"}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold transition-colors ${
                    plan.popular
                      ? "bg-white text-zinc-950 hover:bg-zinc-100"
                      : "bg-zinc-950 text-white hover:bg-zinc-800"
                  }`}
                >
                  <span>{plan.cta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            );
          })}
        </section>

        {/* Feature Comparison Table */}
        <section className="space-y-6">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">Compare all features</h2>
          <div className="rounded-2xl border border-zinc-200 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-6 py-4">Capability</th>
                  <th className="px-6 py-4">Starter</th>
                  <th className="px-6 py-4">Pro</th>
                  <th className="px-6 py-4">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {COMPARISON.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-6 py-4 font-medium text-zinc-950">{row.feature}</td>
                    {[row.starter, row.pro, row.ent].map((has, i) => (
                      <td key={i} className="px-6 py-4">
                        {has ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Minus className="w-4 h-4 text-zinc-300" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
