import { INDUSTRIES, isIndustry } from "@/lib/industries";

// Stock photo by venue type, used when a venue has not uploaded a cover photo yet.
const FALLBACK: Record<string, string> = {
  sports: "/images/venues/badminton.jpg",
  barber: "/images/venues/barber-1.jpg",
  gaming: "/images/venues/gaming-1.jpg",
  salon: "/images/venues/salon-1.jpg",
};

export function coverFor(v: { cover_image?: string | null; category?: string | null; industry?: string | null }): string | null {
  if (v.cover_image) return v.cover_image;
  // An outlet with an industry never borrows another trade's photo: it shows its own stock photo, or none.
  if (v.industry && isIndustry(v.industry)) return INDUSTRIES[v.industry].image || null;
  return FALLBACK[v.category ?? ""] || null;
}
