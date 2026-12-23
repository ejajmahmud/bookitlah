import { instantOf } from "@/lib/util";

/** How many times a customer may move one booking on their own. */
export const MAX_CUSTOMER_MOVES = 2;

export type MoveRefusal = "STATUS" | "TOO_LATE" | "NO_SERVICE" | "LIMIT";
export type MoveCheck = { ok: true } | { ok: false; reason: MoveRefusal };

/** Whether a slot is still far enough away for the customer to change it (same window as free cancellation). */
export function farEnough(date: string, startMin: number, cancelHours: number | null | undefined, now: number = Date.now()) {
  return instantOf(date, startMin).getTime() - now >= (cancelHours ?? 12) * 3600_000;
}

/** Whether the customer may move this booking to another time without calling the venue. */
export function canCustomerMove(b: any, now: number = Date.now()): MoveCheck {
  if (!b || !["pending", "confirmed"].includes(b.status)) return { ok: false, reason: "STATUS" };
  if (!farEnough(b.date, b.start_min, b.cancel_hours, now)) return { ok: false, reason: "TOO_LATE" };
  if (!b.service_id) return { ok: false, reason: "NO_SERVICE" };
  if ((b.moved_count ?? 0) >= MAX_CUSTOMER_MOVES) return { ok: false, reason: "LIMIT" };
  return { ok: true };
}

export function moveRefusalText(reason: MoveRefusal, b: any) {
  switch (reason) {
    case "STATUS":
      return "This booking can no longer be changed.";
    case "TOO_LATE":
      return `Online changes close ${b?.cancel_hours ?? 12} hours before the slot. Please contact the venue.`;
    case "NO_SERVICE":
      return "Contact the venue to change this booking.";
    case "LIMIT":
      return `You have already changed this booking ${MAX_CUSTOMER_MOVES} times. Contact the venue to change it again.`;
  }
}
