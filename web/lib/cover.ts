// Stock photo by venue type, used when a venue has not uploaded a cover photo yet.
const FALLBACK: Record<string, string> = {
  sports: "/images/venues/badminton.jpg",
  barber: "/images/venues/barber-1.jpg",
  gaming: "/images/venues/gaming-1.jpg",
  salon: "/images/venues/salon-1.jpg",
};

export function coverFor(v: { cover_image?: string | null; category?: string | null }): string | null {
  return v.cover_image || FALLBACK[v.category ?? ""] || null;
}
