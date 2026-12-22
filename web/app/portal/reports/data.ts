import { q } from "@/lib/db";

export async function salesRows(outletIds: string[], from: string, to: string) {
  return q<any>(
    `SELECT p.date, p.paid_at, o.name AS outlet, p.purpose, p.method, p.online, p.amount_cents, p.status,
            COALESCE(b.code, ord.code, '') AS reference, COALESCE(c.name, c2.name, '') AS customer
     FROM payments p JOIN outlets o ON o.id = p.outlet_id
     LEFT JOIN bookings b ON b.id = p.booking_id LEFT JOIN customers c ON c.id = b.customer_id
     LEFT JOIN orders ord ON ord.id = p.order_id LEFT JOIN customers c2 ON c2.id = ord.customer_id
     WHERE p.outlet_id = ANY($1) AND p.date BETWEEN $2 AND $3 AND p.status IN ('paid','refunded','refund_due') AND p.purpose <> 'subscription'
     ORDER BY p.paid_at DESC NULLS LAST LIMIT 5000`,
    [outletIds, from, to]
  );
}

export async function bookingRows(outletIds: string[], from: string, to: string) {
  return q<any>(
    `SELECT b.date, b.start_min, b.end_min, o.name AS outlet, b.code, b.service_name, r.name AS resource, b.status, b.source, b.price_cents, b.paid_cents,
            COALESCE(c.name,'') AS customer, COALESCE(c.phone,'') AS phone
     FROM bookings b JOIN outlets o ON o.id = b.outlet_id JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.outlet_id = ANY($1) AND b.date BETWEEN $2 AND $3 ORDER BY b.date, b.start_min LIMIT 5000`,
    [outletIds, from, to]
  );
}
