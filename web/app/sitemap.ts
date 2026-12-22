import { q } from "@/lib/db";
import { LIVE } from "@/lib/public";
import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.bookitlah.my").replace(/\/$/, "");
  const venues = await q<{ slug: string }>(`SELECT o.slug FROM outlets o JOIN businesses b ON b.id = o.business_id WHERE ${LIVE} LIMIT 5000`).catch(() => []);
  return [
    ...["", "/explore", "/pricing", "/business", "/contact", "/terms", "/privacy"].map((p) => ({ url: `${base}${p}` })),
    ...venues.map((v) => ({ url: `${base}/v/${v.slug}` })),
  ];
}
