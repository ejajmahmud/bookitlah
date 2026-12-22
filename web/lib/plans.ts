// Packages and pricing, as published in "BookItLah Packages" by Zylax Technologies.
export type PlanId = "starter" | "pro" | "multi";

export type Feature =
  | "ai"
  | "whatsapp"
  | "boss_whatsapp"
  | "peak_pricing"
  | "staff_commissions"
  | "growth"
  | "multi_outlet"
  | "api";

export const TRIAL_DAYS = 14;
export const COMMISSION_PCT = 2;
export const COMMISSION_CAP_CENTS = 100_00; // per outlet, per month
export const GRACE_DAYS = 7;

export const PLANS: Record<
  PlanId,
  {
    name: string;
    monthlyCents: number;
    yearlyCents: number | null;
    outlets: number;
    staffLimit: number | null;
    features: Feature[];
    blurb: string;
  }
> = {
  starter: {
    name: "Starter",
    monthlyCents: 79_00,
    yearlyCents: 790_00,
    outlets: 1,
    staffLimit: 5,
    features: [],
    blurb: "One small outlet, such as a barbershop or salon with up to 5 staff.",
  },
  pro: {
    name: "Pro",
    monthlyCents: 149_00,
    yearlyCents: 1490_00,
    outlets: 1,
    staffLimit: null,
    features: ["ai", "whatsapp", "boss_whatsapp", "peak_pricing", "staff_commissions", "growth"],
    blurb:
      "One busy outlet that wants the AI Assistant, WhatsApp automation, peak pricing and staff commissions. Recommended for most venues.",
  },
  multi: {
    name: "Multi-branch",
    monthlyCents: 299_00,
    yearlyCents: null,
    outlets: 2,
    staffLimit: null,
    features: ["ai", "whatsapp", "boss_whatsapp", "peak_pricing", "staff_commissions", "growth", "multi_outlet", "api"],
    blurb: "Businesses with 2 or more outlets that want to see every branch together.",
  },
};

export const FEATURE_LABEL: Record<Feature, string> = {
  ai: "AI Assistant",
  whatsapp: "WhatsApp bot and reminders",
  boss_whatsapp: "Boss on WhatsApp",
  peak_pricing: "Peak and off-peak pricing",
  staff_commissions: "Staff commissions",
  growth: "Slot filler, waitlist, win-back and memberships",
  multi_outlet: "Multi-outlet analytics",
  api: "API and webhooks",
};

export interface BusinessLike {
  plan: string;
  status: string;
  trial_ends_at: Date | string | null;
  extra_outlets?: number;
  custom_price_cents?: number | null;
  billing_cycle?: string;
}

export function planOf(b: BusinessLike) {
  return PLANS[(b.plan as PlanId) in PLANS ? (b.plan as PlanId) : "starter"];
}

/** True while the business may use the portal: on trial, paid, or inside the grace period. */
export function isOperational(b: BusinessLike) {
  if (b.status === "active" || b.status === "past_due") return true;
  if (b.status === "trial") return !b.trial_ends_at || new Date(b.trial_ends_at).getTime() > Date.now();
  return false;
}

export function hasFeature(b: BusinessLike, f: Feature) {
  return planOf(b).features.includes(f);
}

export function outletLimit(b: BusinessLike) {
  return planOf(b).outlets + (b.plan === "multi" ? Math.max(0, b.extra_outlets ?? 0) : 0);
}

export function staffLimit(b: BusinessLike) {
  return planOf(b).staffLimit;
}

/** Subscription price for one billing period, in sen. */
export function planPriceCents(b: BusinessLike) {
  if (b.custom_price_cents != null) return b.custom_price_cents;
  const p = planOf(b);
  if (b.billing_cycle === "yearly" && p.yearlyCents != null) return p.yearlyCents;
  return p.monthlyCents;
}

export function trialDaysLeft(b: BusinessLike) {
  if (b.status !== "trial" || !b.trial_ends_at) return 0;
  return Math.max(0, Math.ceil((new Date(b.trial_ends_at).getTime() - Date.now()) / 86_400_000));
}
