import { apiBusiness } from "@/lib/apikey";
import { BookingError, createBooking } from "@/lib/booking";
import { q } from "@/lib/db";
import { emit } from "@/lib/events";
import { isDate, myNow } from "@/lib/util";
import { NextResponse } from "next/server";

function shape(b: any) {
  return { code: b.code, outlet: b.outlet_slug, service: b.service_name, date: b.date, start_min: b.start_min, end_min: b.end_min, status: b.status, source: b.source, price_cents: b.price_cents, paid_cents: b.paid_cents, customer: { name: b.customer_name, phone: b.customer_phone, email: b.customer_email } };
}

// GET /api/v1/bookings?date=YYYY-MM-DD (defaults to today)
export async function GET(request: Request) {
  const auth = await apiBusiness(request);
  if (auth instanceof NextResponse) return auth;
  const date = new URL(request.url).searchParams.get("date") ?? myNow().date;
  if (!isDate(date)) return NextResponse.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  const rows = await q<any>(
    `SELECT b.*, o.slug AS outlet_slug, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
     FROM bookings b JOIN outlets o ON o.id = b.outlet_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.business_id = $1 AND b.date = $2 ORDER BY b.start_min LIMIT 500`,
    [auth.business.id, date]
  );
  return NextResponse.json({ date, bookings: rows.map(shape) });
}

// POST /api/v1/bookings { outlet, service, date, start_min, customer: { name, phone, email } }
export async function POST(request: Request) {
  const auth = await apiBusiness(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => null)) as any;
  const outlet = auth.outlets.find((o) => o.slug === body?.outlet || o.id === body?.outlet);
  if (!outlet || !isDate(body?.date) || !Number.isInteger(body?.start_min) || !body?.service || !body?.customer?.name) {
    return NextResponse.json({ error: "outlet, service, date, start_min and customer.name are required" }, { status: 400 });
  }
  try {
    // Bookings made through the API are confirmed without an online deposit, like counter bookings.
    const { booking, customer } = await createBooking({ outlet: { ...outlet, gateway_active: false }, business: auth.business, serviceId: String(body.service), date: body.date, startMin: body.start_min, customer: { name: String(body.customer.name).slice(0, 80), phone: String(body.customer.phone ?? ""), email: String(body.customer.email ?? "") }, source: "api", notes: String(body.notes ?? "") });
    await emit(auth.business.id, "booking.confirmed", { code: booking.code, date: booking.date, start_min: booking.start_min, paid_cents: 0 });
    return NextResponse.json({ booking: shape({ ...booking, outlet_slug: outlet.slug, customer_name: customer.name, customer_phone: customer.phone, customer_email: customer.email }) }, { status: 201 });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.code }, { status: e.code === "SLOT_TAKEN" ? 409 : 400 });
    throw e;
  }
}
