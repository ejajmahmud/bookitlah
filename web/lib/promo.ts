import type { Queryable } from "@/lib/db";

export type PromoFail = "FORMAT" | "NOT_FOUND" | "INACTIVE" | "NOT_STARTED" | "EXPIRED" | "USED_UP" | "MIN_SPEND" | "NO_DISCOUNT";

export type PromoResult = { ok: true; promo: any; discountCents: number } | { ok: false; reason: PromoFail };

/** Codes are stored in upper case: letters and digits only, 3 to 20 characters. Returns '' when the text cannot be a code. */
export function normPromoCode(raw: unknown) {
  const code = String(raw ?? "").replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{3,20}$/.test(code) ? code : "";
}

/** Discount in sen for a price, never more than the price itself. Fixed values are whole ringgit. */
export function promoDiscount(promo: { kind: string; value: number }, priceCents: number) {
  const raw = promo.kind === "fixed" ? promo.value * 100 : Math.round((priceCents * promo.value) / 100);
  return Math.min(Math.max(0, priceCents), Math.max(0, raw));
}

/** Short description for lists, for example "10% off" or "RM5 off". */
export function promoLabel(promo: { kind: string; value: number }) {
  return promo.kind === "fixed" ? `RM${promo.value} off` : `${promo.value}% off`;
}

/**
 * Check a code against one outlet for a booking of the given price on the given date.
 * The start and end dates are inclusive and compared with the booking date, not today.
 */
export async function validatePromo(db: Queryable, outletId: string, code: string, priceCents: number, date: string): Promise<PromoResult> {
  const norm = normPromoCode(code);
  if (!norm) return { ok: false, reason: "FORMAT" };
  const promo = (await db.query<any>("SELECT * FROM promo_codes WHERE outlet_id = $1 AND code = $2", [outletId, norm]))[0];
  if (!promo) return { ok: false, reason: "NOT_FOUND" };
  if (!promo.active) return { ok: false, reason: "INACTIVE" };
  if (promo.starts_on && date < promo.starts_on) return { ok: false, reason: "NOT_STARTED" };
  if (promo.ends_on && date > promo.ends_on) return { ok: false, reason: "EXPIRED" };
  if (promo.max_uses != null && promo.used >= promo.max_uses) return { ok: false, reason: "USED_UP" };
  if (priceCents < promo.min_cents) return { ok: false, reason: "MIN_SPEND" };
  const discountCents = promoDiscount(promo, priceCents);
  if (discountCents <= 0) return { ok: false, reason: "NO_DISCOUNT" };
  return { ok: true, promo, discountCents };
}

/** Count one use. A single UPDATE, so two bookings racing for the last use cannot both succeed. */
export async function redeemPromo(db: Queryable, promoId: string) {
  const rows = await db.query<any>(
    "UPDATE promo_codes SET used = used + 1 WHERE id = $1 AND active AND (max_uses IS NULL OR used < max_uses) RETURNING *",
    [promoId]
  );
  return rows[0] ?? null;
}
