import { apiBusiness } from "@/lib/apikey";
import { availability } from "@/lib/booking";
import { q1 } from "@/lib/db";
import { isDate } from "@/lib/util";
import { NextResponse } from "next/server";

// GET /api/v1/availability?outlet=<slug>&service=<id>&date=YYYY-MM-DD
export async function GET(request: Request) {
  const auth = await apiBusiness(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const outlet = auth.outlets.find((o) => o.slug === sp.get("outlet") || o.id === sp.get("outlet"));
  const date = sp.get("date") ?? "";
  if (!outlet || !isDate(date)) return NextResponse.json({ error: "outlet and date (YYYY-MM-DD) are required" }, { status: 400 });
  const service = await q1<any>("SELECT * FROM services WHERE id = $1 AND outlet_id = $2 AND active", [sp.get("service") ?? "", outlet.id]);
  if (!service) return NextResponse.json({ error: "Unknown service for this outlet" }, { status: 400 });
  const slots = await availability(outlet, service, date, auth.business);
  return NextResponse.json({ outlet: outlet.slug, service: service.id, date, slots: slots.map((s) => ({ start_min: s.start, end_min: s.end, price_cents: s.cents, free_resources: s.free.length })) });
}
