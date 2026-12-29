import { q, q1 } from "@/lib/db";

/** Only published outlets of businesses that are on trial or paid up are shown and bookable. */
export const LIVE = "o.published AND (b.status IN ('active','past_due') OR (b.status = 'trial' AND b.trial_ends_at > now())) AND (b.plan <> 'launch' OR o.gateway_active)";

const CARD = `o.id, o.slug, o.name, o.category, o.industry, o.area, o.address, o.cover_image, o.description, o.gateway_active,
  (SELECT MIN(price_cents) FROM services s WHERE s.outlet_id = o.id AND s.active) AS from_cents,
  (SELECT ROUND(AVG(rating)::numeric, 1)::float FROM reviews r WHERE r.outlet_id = o.id) AS rating,
  (SELECT COUNT(*)::int FROM reviews r WHERE r.outlet_id = o.id) AS review_count`;

export async function listVenues(f: { q?: string; category?: string; area?: string; sort?: string; limit?: number }) {
  const where = [LIVE];
  const params: unknown[] = [];
  if (f.category && ["sports", "barber", "gaming", "salon", "other"].includes(f.category)) {
    params.push(f.category);
    where.push(`o.category = $${params.length}`);
  }
  if (f.area) {
    params.push(`%${f.area.toLowerCase()}%`);
    where.push(`(lower(o.area) LIKE $${params.length} OR lower(o.address) LIKE $${params.length})`);
  }
  for (const word of (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
    params.push(`%${word}%`);
    const i = params.length;
    where.push(
      `(lower(o.name) LIKE $${i} OR lower(o.area) LIKE $${i} OR lower(o.address) LIKE $${i} OR lower(o.category) LIKE $${i} OR lower(o.description) LIKE $${i}
        OR EXISTS (SELECT 1 FROM services s WHERE s.outlet_id = o.id AND s.active AND lower(s.name) LIKE $${i}))`
    );
  }
  const order = f.sort === "price" ? "from_cents ASC NULLS LAST" : f.sort === "rating" ? "rating DESC NULLS LAST, review_count DESC" : "review_count DESC, o.created_at DESC";
  params.push(Math.min(60, f.limit ?? 30));
  return q<any>(`SELECT ${CARD} FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT $${params.length}`, params);
}

export async function categoryCounts() {
  const rows = await q<{ category: string; c: number }>(`SELECT o.category, COUNT(*)::int AS c FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE ${LIVE} GROUP BY o.category`);
  return Object.fromEntries(rows.map((r) => [r.category, r.c])) as Record<string, number>;
}

export async function areas() {
  const rows = await q<{ area: string }>(`SELECT DISTINCT o.area FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE ${LIVE} AND o.area <> '' ORDER BY o.area LIMIT 60`);
  return rows.map((r) => r.area);
}

export async function getVenue(slug: string) {
  const outlet = await q1<any>(`SELECT o.* FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE o.slug = $1 AND ${LIVE}`, [slug]);
  if (!outlet) return null;
  const [business, services, addons, reviews, stats] = await Promise.all([
    q1<any>("SELECT * FROM businesses WHERE id = $1", [outlet.business_id]),
    q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [outlet.id]),
    q<any>("SELECT * FROM addons WHERE outlet_id = $1 AND active ORDER BY name", [outlet.id]),
    q<any>("SELECT name, rating, comment, created_at FROM reviews WHERE outlet_id = $1 ORDER BY created_at DESC LIMIT 20", [outlet.id]),
    q1<any>("SELECT ROUND(AVG(rating)::numeric, 1)::float AS rating, COUNT(*)::int AS n FROM reviews WHERE outlet_id = $1", [outlet.id]),
  ]);
  return { outlet, business, services, addons, reviews, rating: stats?.rating ?? null, reviewCount: stats?.n ?? 0 };
}

export function mapsUrl(o: { name: string; address?: string; lat?: number | null; lng?: number | null }) {
  const dest = o.lat != null && o.lng != null ? `${o.lat},${o.lng}` : `${o.name} ${o.address ?? ""}`.trim();
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export function mapsEmbed(o: { name: string; address?: string; lat?: number | null; lng?: number | null }) {
  const place = o.lat != null && o.lng != null ? `${o.lat},${o.lng}` : `${o.name} ${o.address ?? ""}`.trim();
  return `https://www.google.com/maps?q=${encodeURIComponent(place)}&output=embed`;
}
