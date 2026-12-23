import { cancelBooking } from "@/lib/booking";
import { q } from "@/lib/db";
import { emit } from "@/lib/events";
import { notifyVenue, offerWaitlist, sendCancellation } from "@/lib/messages";
import { refundPayment } from "@/lib/payments";

/**
 * A customer cancels inside the free window: free the slot, send the online payment back,
 * tell the customer and the venue, and offer the slot to the waitlist.
 */
export async function customerCancel(b: { id: string; business_id: string; outlet_id: string; code: string; date: string; start_min: number; end_min: number }) {
  const done = await cancelBooking(b.id);
  if (!done) return false;
  const pays = await q<{ id: string }>("SELECT id FROM payments WHERE booking_id = $1 AND status = 'paid' AND online", [b.id]);
  for (const p of pays) await refundPayment(p.id).catch(() => {});
  await sendCancellation(b.id).catch(() => {});
  await notifyVenue(b.id, "cancelled").catch(() => {});
  await offerWaitlist(b.outlet_id, b.date, b.start_min, b.end_min).catch(() => {});
  await emit(b.business_id, "booking.cancelled", { code: b.code, date: b.date, start_min: b.start_min }).catch(() => {});
  return true;
}
