import { q, q1 } from "@/lib/db";
import { rm } from "@/lib/util";

export type NotificationKind = "booking" | "cancel" | "refund" | "stock" | (string & {});

export interface NotificationInput {
  /** Leave empty for a business-wide notification that every outlet sees. */
  outletId?: string | null;
  kind: NotificationKind;
  title: string;
  body?: string;
  /** A path inside the portal, such as /portal/bookings. */
  href?: string;
}

/** Add an in-app notification for a venue. Never throws: a failed alert must not break a booking or a sale. */
export async function notify(businessId: string, n: NotificationInput): Promise<boolean> {
  try {
    if (!businessId || !n.title) return false;
    await q("INSERT INTO notifications (business_id, outlet_id, kind, title, body, href) VALUES ($1,$2,$3,$4,$5,$6)", [
      businessId,
      n.outletId || null,
      String(n.kind ?? "").slice(0, 40),
      n.title.slice(0, 200),
      (n.body ?? "").slice(0, 500),
      (n.href ?? "").slice(0, 300),
    ]);
    return true;
  } catch {
    return false;
  }
}

// A notification with no outlet is business-wide. Otherwise it is only for people who can see that outlet.
const SCOPE = "business_id = $1 AND (outlet_id IS NULL OR outlet_id = ANY($2))";

export async function unreadCount(businessId: string, outletIds: string[]): Promise<number> {
  const row = await q1<{ n: number }>(`SELECT COUNT(*)::int AS n FROM notifications WHERE ${SCOPE} AND read_at IS NULL`, [businessId, outletIds]);
  return row?.n ?? 0;
}

export async function listNotifications(businessId: string, outletIds: string[], limit = 100) {
  const max = Math.max(1, Math.min(500, Math.round(limit) || 100));
  return q<any>(`SELECT * FROM notifications WHERE ${SCOPE} ORDER BY created_at DESC, id DESC LIMIT ${max}`, [businessId, outletIds]);
}

/** Mark everything this person can see as read. Returns how many were changed. */
export async function markAllRead(businessId: string, outletIds: string[]): Promise<number> {
  const rows = await q<any>(`UPDATE notifications SET read_at = now() WHERE ${SCOPE} AND read_at IS NULL RETURNING id`, [businessId, outletIds]);
  return rows.length;
}

/** A product has just dropped to its low stock level. `outlet` needs id, business_id and name. */
export async function notifyLowStock(product: { name: string; stock: number; low_stock_at: number }, outlet: { id: string; business_id: string; name?: string }) {
  return notify(outlet.business_id, {
    outletId: outlet.id,
    kind: "stock",
    title: `Low stock: ${product.name}`,
    body: `${product.stock} left${outlet.name ? ` at ${outlet.name}` : ""}. The alert level is ${product.low_stock_at}.`,
    href: "/portal/inventory",
  });
}

/** A refund is waiting for the venue to pay it back. */
export async function notifyRefundDue(businessId: string, outletId: string | null, amountCents: number) {
  return notify(businessId, {
    outletId,
    kind: "refund",
    title: "A refund is waiting",
    body: `${rm(amountCents)} needs to be returned to a customer.`,
    href: "/portal/refunds",
  });
}
