import { q, q1 } from "@/lib/db";
import { calendar } from "@/lib/ics";
import { addDays, myNow } from "@/lib/util";

// A private calendar feed for one outlet. Subscribe to it from Google Calendar, Apple Calendar or Outlook.
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const outlet = await q1<any>("SELECT id, name, address FROM outlets WHERE ics_token = $1", [(await params).token.replace(/\.ics$/, "")]);
  if (!outlet) return new Response("Not found", { status: 404 });
  const today = myNow().date;
  const rows = await q<any>(
    `SELECT b.id, b.code, b.date, b.start_min, b.end_min, b.service_name, b.status, r.name AS resource_name, c.name AS customer_name, c.phone
     FROM bookings b JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.outlet_id = $1 AND b.date BETWEEN $2 AND $3 AND b.status IN ('confirmed','checked_in','completed') ORDER BY b.date, b.start_min LIMIT 2000`,
    [outlet.id, addDays(today, -30), addDays(today, 90)]
  );
  return calendar(
    `${outlet.name} bookings`,
    rows.map((b) => ({ uid: b.id, date: b.date, startMin: b.start_min, endMin: b.end_min, summary: `${b.customer_name ?? "Guest"} - ${b.service_name} (${b.resource_name})`, location: outlet.address, description: `Booking ${b.code}${b.phone ? `, +${b.phone}` : ""}` }))
  );
}
