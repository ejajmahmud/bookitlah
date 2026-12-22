import { rateLimit } from "@/lib/accounts";
import { q, q1 } from "@/lib/db";
import { hasFeature, isOperational } from "@/lib/plans";
import { sha256 } from "@/lib/util";
import { NextResponse } from "next/server";

/** Authenticate a public API call by its bearer key. Returns the business, or an error response. */
export async function apiBusiness(request: Request): Promise<{ business: any; outlets: any[] } | NextResponse> {
  const header = request.headers.get("authorization") ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!key) return NextResponse.json({ error: "Missing bearer API key" }, { status: 401 });
  const row = await q1<any>("SELECT * FROM api_keys WHERE key_hash = $1", [sha256(key)]);
  if (!row) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  const business = await q1<any>("SELECT * FROM businesses WHERE id = $1", [row.business_id]);
  if (!business || !isOperational(business) || !hasFeature(business, "api")) return NextResponse.json({ error: "API access is not active for this account" }, { status: 403 });
  if (!(await rateLimit(`api:${row.id}`, 120, 60))) return NextResponse.json({ error: "Rate limit exceeded: 120 requests a minute" }, { status: 429 });
  await q("UPDATE api_keys SET last_used_at = now() WHERE id = $1", [row.id]);
  return { business, outlets: await q<any>("SELECT * FROM outlets WHERE business_id = $1", [business.id]) };
}
