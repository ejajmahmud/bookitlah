import type { Feature } from "@/lib/plans";
import type { Role } from "@/lib/session";

export interface NavItem {
  href: string;
  label: string;
  group: string;
  minRole?: Role;
  feature?: Feature;
  /** Shown only to industries that use it. */
  only?: "events" | "rental";
}

export const NAV: NavItem[] = [
  { group: "Today", href: "/portal", label: "Overview" },
  { group: "Today", href: "/portal/calendar", label: "Calendar" },
  { group: "Today", href: "/portal/bookings", label: "Bookings" },
  { group: "Today", href: "/portal/events", label: "Events and groups", minRole: "manager", only: "events" },
  { group: "Today", href: "/portal/rentals", label: "Rentals", only: "rental" },
  { group: "Today", href: "/portal/checkin", label: "QR check-in" },
  { group: "Today", href: "/portal/pos", label: "Counter POS" },
  { group: "Manage", href: "/portal/customers", label: "Customers" },
  { group: "Manage", href: "/portal/dresses", label: "Dresses", minRole: "manager", only: "rental" },
  { group: "Manage", href: "/portal/inventory", label: "Inventory", minRole: "manager" },
  { group: "Manage", href: "/portal/services", label: "Services and courts", minRole: "manager" },
  { group: "Manage", href: "/portal/staff", label: "Staff", minRole: "manager" },
  { group: "Manage", href: "/portal/invoices", label: "Invoices", minRole: "manager" },
  { group: "Manage", href: "/portal/refunds", label: "Refunds", minRole: "manager" },
  { group: "Manage", href: "/portal/closing", label: "Cash closing", minRole: "manager" },
  { group: "Manage", href: "/portal/reports", label: "Reports", minRole: "manager" },
  { group: "Manage", href: "/portal/insights", label: "Insights", minRole: "manager" },
  { group: "Grow", href: "/portal/share", label: "Share and embed" },
  { group: "Grow", href: "/portal/promos", label: "Promo codes", minRole: "manager" },
  { group: "Grow", href: "/portal/pricing", label: "Peak pricing", minRole: "manager", feature: "peak_pricing" },
  { group: "Grow", href: "/portal/commissions", label: "Commissions", minRole: "owner", feature: "staff_commissions" },
  { group: "Grow", href: "/portal/growth", label: "Fill and win back", minRole: "manager", feature: "growth" },
  { group: "Grow", href: "/portal/whatsapp", label: "WhatsApp", minRole: "manager", feature: "whatsapp" },
  { group: "Grow", href: "/portal/ai", label: "AI Assistant", minRole: "manager", feature: "ai" },
  { group: "Business", href: "/portal/outlets", label: "Outlets", minRole: "owner" },
  { group: "Business", href: "/portal/integrations", label: "Integrations", minRole: "owner" },
  { group: "Business", href: "/portal/developers", label: "API and webhooks", minRole: "owner", feature: "api" },
  { group: "Business", href: "/portal/settings", label: "Settings", minRole: "manager" },
  { group: "Business", href: "/portal/billing", label: "Billing", minRole: "owner" },
];
