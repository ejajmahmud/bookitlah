import { rateCount, rateLimit } from "@/lib/accounts";
import { getBookingByCode } from "@/lib/booking";
import { calendar } from "@/lib/ics";
import { clientIp } from "@/lib/session";
import { appUrl } from "@/lib/util";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  // Same limit as the ticket page, so codes cannot be guessed through this address instead.
  const key = `lookup:${await clientIp()}`;
  if ((await rateCount(key, 900)) >= 20) return new Response("Not found", { status: 404 });
  const b = await getBookingByCode((await params).code);
  if (!b) {
    await rateLimit(key, 20, 900);
    return new Response("Not found", { status: 404 });
  }
  return calendar(b.outlet_name, [
    { uid: b.id, date: b.date, startMin: b.start_min, endMin: b.end_min, summary: `${b.service_name} at ${b.outlet_name}`, location: b.outlet_address, description: `Booking ${b.code}. Ticket: ${appUrl()}/booking/${b.code}`, cancelled: !["confirmed", "checked_in", "completed", "pending"].includes(b.status) },
  ]);
}
