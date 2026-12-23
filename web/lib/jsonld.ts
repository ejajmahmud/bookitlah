import { rm } from "@/lib/util";

const TYPES: Record<string, string> = {
  sports: "SportsActivityLocation",
  barber: "HairSalon",
  salon: "BeautySalon",
  gaming: "EntertainmentBusiness",
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function schemaType(category: string | null | undefined) {
  return TYPES[String(category ?? "")] ?? "LocalBusiness";
}

function clock(min: number) {
  const m = Math.max(0, Math.min(1439, Math.round(min))); // midnight closing is written as 23:59
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Opening hours keyed "0".."6" (Sunday..Saturday) with [openMinute, closeMinute] pairs, as schema.org entries. */
export function openingHoursSpec(openHours: unknown) {
  const hours = (openHours && typeof openHours === "object" ? openHours : {}) as Record<string, unknown>;
  const out: Record<string, string>[] = [];
  for (let d = 0; d < 7; d++) {
    const list = hours[String(d)];
    if (!Array.isArray(list)) continue;
    for (const iv of list) {
      if (!Array.isArray(iv) || !(Number(iv[1]) > Number(iv[0]))) continue;
      out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: `https://schema.org/${DAYS[d]}`, opens: clock(Number(iv[0])), closes: clock(Number(iv[1])) });
    }
  }
  return out;
}

function absolute(url: string, base: string) {
  if (/^https?:\/\//i.test(url)) return url;
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

export interface JsonLdVenue {
  outlet: any;
  services?: any[];
  rating?: number | null;
  reviewCount?: number | null;
}

/** schema.org description of a venue for search engines. */
export function venueJsonLd(venue: JsonLdVenue, baseUrl: string) {
  const o = venue.outlet ?? {};
  const base = String(baseUrl ?? "").replace(/\/$/, "");
  const url = `${base}/v/${o.slug}`;
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": schemaType(o.category),
    "@id": url,
    name: o.name,
    url,
  };
  if (o.description) data.description = o.description;
  if (o.cover_image) data.image = absolute(String(o.cover_image), base);
  if (o.phone) data.telephone = o.phone;

  const address: Record<string, string> = { "@type": "PostalAddress", addressCountry: "MY" };
  if (o.address) address.streetAddress = o.address;
  if (o.area) address.addressLocality = o.area;
  data.address = address;

  const lat = o.lat == null || o.lat === "" ? NaN : Number(o.lat);
  const lng = o.lng == null || o.lng === "" ? NaN : Number(o.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) data.geo = { "@type": "GeoCoordinates", latitude: lat, longitude: lng };

  const hours = openingHoursSpec(o.open_hours);
  if (hours.length) data.openingHoursSpecification = hours;

  const prices = (venue.services ?? [])
    .filter((s) => s && s.active !== false && Number.isFinite(Number(s.price_cents)))
    .map((s) => Number(s.price_cents));
  if (prices.length) {
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    data.priceRange = lo === hi ? rm(lo) : `${rm(lo)} - ${rm(hi)}`;
  }

  const count = Number(venue.reviewCount ?? 0);
  const rating = Number(venue.rating);
  if (count >= 1 && Number.isFinite(rating) && rating > 0) {
    data.aggregateRating = { "@type": "AggregateRating", ratingValue: rating, reviewCount: count, bestRating: 5, worstRating: 1 };
  }
  return data;
}

/** JSON that is safe inside a script tag: no character that could close the tag or start a comment. */
export function jsonLdString(data: unknown) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
