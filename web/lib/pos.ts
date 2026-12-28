import { tx } from "@/lib/db";
import { nextNumber, upsertCustomer } from "@/lib/booking";
import { notifyLowStock } from "@/lib/notifications";
import { createInvoice } from "@/lib/payments";
import { myNow, randomCode } from "@/lib/util";

export class PosError extends Error {}

export interface CartLine {
  kind: "product" | "service" | "booking" | "pass" | "custom";
  id?: string;
  qty: number;
  memberId?: string | null;
  name?: string;
  cents?: number;
}

export const METHODS = ["cash", "duitnow_qr", "card", "bank_transfer"] as const;

/**
 * Ring up a counter sale in one transaction: prices come from the database, stock goes down,
 * booking balances are settled, and an invoice is issued. Counter sales carry no commission.
 */
export async function createOrder(input: {
  business: any;
  outlet: any;
  lines: CartLine[];
  method: string;
  discountCents?: number;
  memberId?: string | null;
  customer?: { name?: string; phone?: string; email?: string };
  allowCustom?: boolean;
  byName?: string;
}) {
  const { business, outlet } = input;
  if (!Array.isArray(input.lines) || !input.lines.length) throw new PosError("Add at least one item.");
  if (!METHODS.includes(input.method as any)) throw new PosError("Choose a payment method.");
  const lowStock: any[] = [];
  const result = await tx(async (db) => {
    lowStock.length = 0;
    const memberIds = new Set((await db.query<any>("SELECT id FROM members WHERE business_id = $1 AND active", [business.id])).map((m) => m.id));
    const seller = input.memberId && memberIds.has(input.memberId) ? input.memberId : null;
    const items: { kind: string; ref: string | null; name: string; qty: number; cents: number; member: string | null }[] = [];
    const bookingsToSettle: { id: string; cents: number }[] = [];
    const passesToGrant: any[] = [];

    const seenBookings = new Set<string>();
    for (const l of input.lines.slice(0, 50)) {
      if (!l || typeof l !== "object") throw new PosError("One of the items could not be added.");
      const rawQty = Number(l.qty);
      const qty = Math.max(1, Math.min(999, Number.isFinite(rawQty) ? Math.round(rawQty) : 1));
      if (l.kind === "booking") {
        if (seenBookings.has(String(l.id))) continue;
        seenBookings.add(String(l.id));
      }
      const member = l.memberId && memberIds.has(l.memberId) ? l.memberId : seller;
      if (l.kind === "product") {
        const p = (await db.query<any>("UPDATE products SET stock = stock - $3 WHERE id = $1 AND outlet_id = $2 AND active AND stock >= $3 RETURNING *", [l.id, outlet.id, qty]))[0];
        if (!p) throw new PosError("Not enough stock for one of the products. Check the quantity.");
        await db.query("INSERT INTO stock_moves (product_id, delta, reason, by_name) VALUES ($1,$2,'Sale',$3)", [p.id, -qty, input.byName ?? ""]);
        // Alert only on the sale that takes stock from above the alert level to at or below it.
        if (p.stock <= p.low_stock_at && p.stock + qty > p.low_stock_at) lowStock.push(p);
        items.push({ kind: "product", ref: p.id, name: p.name, qty, cents: p.price_cents, member });
      } else if (l.kind === "service") {
        const s = (await db.query<any>("SELECT * FROM services WHERE id = $1 AND outlet_id = $2", [l.id, outlet.id]))[0];
        if (!s) throw new PosError("A service in the cart no longer exists.");
        items.push({ kind: "service", ref: s.id, name: s.name, qty, cents: s.price_cents, member });
      } else if (l.kind === "booking") {
        const b = (await db.query<any>("SELECT * FROM bookings WHERE id = $1 AND outlet_id = $2 AND status IN ('confirmed','checked_in','completed') FOR UPDATE", [l.id, outlet.id]))[0];
        if (!b) throw new PosError("That booking cannot be paid here.");
        if (b.event_id) throw new PosError(`Booking ${b.code} is part of a group event. Take the payment from the event, under Events.`);
        const balance = b.price_cents - b.paid_cents;
        if (balance <= 0) throw new PosError(`Booking ${b.code} is already fully paid.`);
        items.push({ kind: "booking", ref: b.id, name: `Balance for booking ${b.code} (${b.service_name})`, qty: 1, cents: balance, member: b.member_id ?? member });
        bookingsToSettle.push({ id: b.id, cents: balance });
      } else if (l.kind === "pass") {
        const p = (await db.query<any>("SELECT * FROM passes WHERE id = $1 AND outlet_id = $2 AND active", [l.id, outlet.id]))[0];
        if (!p) throw new PosError("That package is not available.");
        items.push({ kind: "pass", ref: p.id, name: p.name, qty: 1, cents: p.price_cents, member });
        passesToGrant.push(p);
      } else if (l.kind === "custom" && input.allowCustom) {
        const cents = Math.max(0, Math.round(l.cents ?? 0));
        if (!l.name || cents <= 0) throw new PosError("A custom item needs a name and an amount.");
        items.push({ kind: "custom", ref: null, name: l.name.slice(0, 80), qty, cents, member });
      } else {
        throw new PosError("One of the items could not be added.");
      }
    }

    const subtotal = items.reduce((s, i) => s + i.qty * i.cents, 0);
    const discount = Math.max(0, Math.min(subtotal, Math.round(input.discountCents ?? 0)));
    const total = subtotal - discount;
    const c = input.customer;
    const customer = c && (c.phone || c.email || c.name) ? await upsertCustomer(db, business.id, { name: c.name || "Walk-in", phone: c.phone, email: c.email }, true) : null;
    if (passesToGrant.length && !customer) throw new PosError("Enter the customer's name and mobile number to sell a package.");
    const today = myNow().date;
    const seq = await nextNumber(db, `ord:${outlet.id}:${today}`);
    const order = (
      await db.query<any>(
        `INSERT INTO orders (code, business_id, outlet_id, customer_id, member_id, booking_id, subtotal_cents, discount_cents, total_cents, method, date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [`${randomCode("S", 4)}-${today.replace(/-/g, "").slice(2)}-${seq}`, business.id, outlet.id, customer?.id ?? null, seller, bookingsToSettle[0]?.id ?? null, subtotal, discount, total, input.method, today]
      )
    )[0];
    for (const i of items) {
      await db.query("INSERT INTO order_items (order_id, kind, ref_id, name, qty, unit_cents, member_id) VALUES ($1,$2,$3,$4,$5,$6,$7)", [order.id, i.kind, i.ref, i.name, i.qty, i.cents, i.member]);
    }
    await db.query(
      "INSERT INTO payments (business_id, outlet_id, order_id, booking_id, purpose, provider, method, amount_cents, online, status, date, paid_at) VALUES ($1,$2,$3,$4,'counter','counter',$5,$6,false,'paid',$7,now())",
      [business.id, outlet.id, order.id, bookingsToSettle[0]?.id ?? null, input.method, total, today]
    );
    for (const b of bookingsToSettle) {
      await db.query("UPDATE bookings SET paid_cents = paid_cents + $2, status = CASE WHEN status = 'confirmed' THEN 'checked_in' ELSE status END, checked_in_at = COALESCE(checked_in_at, now()) WHERE id = $1", [b.id, b.cents]);
    }
    for (const p of passesToGrant) {
      const expires = new Date(Date.now() + p.valid_days * 86_400_000 + 8 * 3600_000).toISOString().slice(0, 10);
      await db.query("INSERT INTO customer_passes (pass_id, customer_id, credits_left, expires_at) VALUES ($1,$2,$3,$4)", [p.id, customer!.id, p.credits, expires]);
    }
    if (customer) await db.query("UPDATE customers SET last_visit_at = now() WHERE id = $1", [customer.id]);
    const lines = items.map((i) => ({ name: i.name, qty: i.qty, cents: i.cents }));
    if (discount) lines.push({ name: "Discount", qty: 1, cents: -discount });
    const invoice = await createInvoice(db, { businessId: business.id, outletId: outlet.id, customerId: customer?.id ?? null, orderId: order.id, bookingId: bookingsToSettle[0]?.id ?? null, billTo: customer?.name ?? "", email: customer?.email ?? "", lines, paidCents: total });
    return { order, invoice, customer };
  });
  for (const p of lowStock) await notifyLowStock(p, { id: outlet.id, business_id: business.id, name: outlet.name });
  return result;
}
