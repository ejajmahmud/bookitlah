import { getBookingByCode } from "@/lib/booking";
import { calendar } from "@/lib/ics";
import { appUrl } from "@/lib/util";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const b = await getBookingByCode((await params).code);
  if (!b) return new Response("Not found", { status: 404 });
  return calendar(b.outlet_name, [
    { uid: b.id, date: b.date, startMin: b.start_min, endMin: b.end_min, summary: `${b.service_name} at ${b.outlet_name}`, location: b.outlet_address, description: `Booking ${b.code}. Ticket: ${appUrl()}/booking/${b.code}`, cancelled: !["confirmed", "checked_in", "completed", "pending"].includes(b.status) },
  ]);
}
