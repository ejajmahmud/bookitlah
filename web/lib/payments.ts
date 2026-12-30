import { q, q1, tx, type Queryable } from "@/lib/db";
import { confirmBooking, nextNumber } from "@/lib/booking";
import { emit } from "@/lib/events";
import { sendEmail } from "@/lib/notify";
import { notifyRefundDue } from "@/lib/notifications";
import { commissionTerms } from "@/lib/plans";
import { appUrl, escapeHtml, fmtDate, fmtTime, hmacHex, myNow, rm, safeEqual, unseal } from "@/lib/util";

const HITPAY_URL = (process.env.HITPAY_API_URL ?? "https://api.hit-pay.com/v1").replace(/\/$/, "");

export interface GatewayKeys {
  apiKey: string;
  salt: string;
}

export function outletKeys(outlet: any): GatewayKeys | null {
  if (!outlet?.gateway_active) return null;
  const apiKey = unseal(outlet.hitpay_key_enc);
  const salt = unseal(outlet.hitpay_salt_enc);
  return apiKey && salt ? { apiKey, salt } : null;
}

/** Keys for payments already in flight: settling, syncing and refunding must still work after online payment is switched off. */
export function outletKeysStored(outlet: any): GatewayKeys | null {
  const apiKey = unseal(outlet?.hitpay_key_enc);
  const salt = unseal(outlet?.hitpay_salt_enc);
  return apiKey && salt ? { apiKey, salt } : null;
}

export function platformKeys(): GatewayKeys | null {
  const apiKey = process.env.HITPAY_API_KEY;
  const salt = process.env.HITPAY_WEBHOOK_SALT;
  return apiKey && salt ? { apiKey, salt } : null;
}

export async function hitpay(keys: GatewayKeys, path: string, init?: { method?: string; body?: Record<string, unknown> }) {
  const res = await fetch(`${HITPAY_URL}${path}`, {
    method: init?.method ?? "GET",
    headers: { "X-BUSINESS-API-KEY": keys.apiKey, "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HitPay ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data as any;
}

/** Check that a pair of gateway keys works, before an outlet is switched to online deposits. */
export async function testKeys(keys: GatewayKeys) {
  try {
    await hitpay(keys, "/payment-requests?per_page=1");
    return true;
  } catch {
    return false;
  }
}

/** HitPay signs webhooks with HMAC-SHA256 over the sorted key and value pairs, hmac excluded. */
export function verifyHitpaySignature(params: URLSearchParams, salt: string) {
  const received = params.get("hmac") ?? "";
  const source = Array.from(params.entries())
    .filter(([k]) => k !== "hmac")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}${v}`)
    .join("");
  return Boolean(received) && safeEqual(received, hmacHex(salt, source));
}

/** Start an online deposit for a booking. Returns the hosted checkout address. */
export async function startBookingPayment(booking: any, outlet: any, customer: { name?: string; email?: string; phone?: string }) {
  const keys = outletKeys(outlet);
  if (!keys) throw new Error("GATEWAY_INACTIVE");
  const amount = booking.deposit_cents as number;
  const pay = (
    await q<any>(
      `INSERT INTO payments (business_id, outlet_id, booking_id, purpose, amount_cents, online, date)
       VALUES ($1,$2,$3,'booking',$4,true,$5) RETURNING *`,
      [booking.business_id, outlet.id, booking.id, amount, myNow().date]
    )
  )[0];
  const data = await hitpay(keys, "/payment-requests", {
    method: "POST",
    body: {
      amount: (amount / 100).toFixed(2),
      currency: "MYR",
      purpose: `${outlet.name} booking ${booking.code}`.slice(0, 250),
      reference_number: pay.id,
      name: customer.name || undefined,
      email: customer.email || undefined,
      redirect_url: `${appUrl()}/booking/${booking.code}?paid=1`,
      webhook: `${appUrl()}/api/webhooks/hitpay?o=${outlet.id}`,
      payment_methods: ["duitnow", "fpx"],
    },
  }).catch(async (err) => {
    // Some accounts have not enabled every method: retry and let HitPay offer what is available.
    if (!/payment_methods|method/i.test(String(err.message))) throw err;
    return hitpay(keys, "/payment-requests", {
      method: "POST",
      body: {
        amount: (amount / 100).toFixed(2),
        currency: "MYR",
        purpose: `${outlet.name} booking ${booking.code}`.slice(0, 250),
        reference_number: pay.id,
        email: customer.email || undefined,
        redirect_url: `${appUrl()}/booking/${booking.code}?paid=1`,
        webhook: `${appUrl()}/api/webhooks/hitpay?o=${outlet.id}`,
      },
    });
  });
  await q("UPDATE payments SET provider_ref = $2, checkout_url = $3 WHERE id = $1", [pay.id, String(data.id), String(data.url)]);
  return String(data.url);
}

/** Commission on an online booking payment: 5% uncapped on the launch offer, otherwise 2% capped per outlet per month. */
async function recordCommission(db: Queryable, pay: any) {
  const month = (pay.date as string).slice(0, 7);
  const biz = (await db.query<{ plan: string }>("SELECT plan FROM businesses WHERE id = $1", [pay.business_id]))[0];
  let terms = commissionTerms(biz ?? { plan: "starter" });
  // A walk-in who paid through the counter QR. HQ may set its own rate for these; with none set, standard terms apply.
  const src = pay.booking_id ? (await db.query<{ source: string }>("SELECT source FROM bookings WHERE id = $1", [pay.booking_id]))[0]?.source : "";
  if (src === "counter_qr") {
    const own = (await db.query<{ value: string }>("SELECT value FROM settings WHERE key = 'counter_qr_commission_pct'"))[0]?.value ?? "";
    if (own !== "" && Number.isFinite(Number(own))) terms = { ...terms, pct: Math.max(0, Math.min(20, Number(own))) };
  }
  const used = (await db.query<{ s: number }>("SELECT COALESCE(SUM(fee_cents),0)::int AS s FROM commissions WHERE outlet_id = $1 AND month = $2", [pay.outlet_id, month]))[0].s;
  const raw = Math.round((pay.amount_cents * terms.pct) / 100);
  const fee = terms.capCents == null ? raw : Math.max(0, Math.min(raw, terms.capCents - used));
  await db.query(
    "INSERT INTO commissions (business_id, outlet_id, payment_id, month, base_cents, fee_cents) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (payment_id) DO NOTHING",
    [pay.business_id, pay.outlet_id, pay.id, month, pay.amount_cents, fee]
  );
}

export async function createInvoice(
  db: Queryable,
  inv: { businessId: string; outletId: string; customerId?: string | null; bookingId?: string | null; orderId?: string | null; billTo: string; email: string; lines: { name: string; qty: number; cents: number }[]; paidCents: number }
) {
  const month = myNow().month.replace("-", "");
  const seq = await nextNumber(db, `inv:${inv.businessId}:${month}`);
  const total = inv.lines.reduce((s, l) => s + l.qty * l.cents, 0);
  const short = inv.businessId.slice(0, 4).toUpperCase();
  return (
    await db.query<any>(
      `INSERT INTO invoices (number, business_id, outlet_id, customer_id, booking_id, order_id, bill_to, email, lines, total_cents, paid_cents, date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [`INV-${short}-${month}-${String(seq).padStart(4, "0")}`, inv.businessId, inv.outletId, inv.customerId ?? null, inv.bookingId ?? null, inv.orderId ?? null, inv.billTo, inv.email, JSON.stringify(inv.lines), total, inv.paidCents, myNow().date]
    )
  )[0];
}

export async function emailInvoice(invoiceId: string) {
  const inv = await q1<any>("SELECT i.*, o.name AS outlet_name FROM invoices i JOIN outlets o ON o.id = i.outlet_id WHERE i.id = $1", [invoiceId]);
  if (!inv?.email) return false;
  const rows = (inv.lines as any[])
    .map((l) => `<tr><td style="padding:6px 0;">${escapeHtml(l.name)} x ${l.qty}</td><td style="padding:6px 0;text-align:right;">${rm(l.qty * l.cents)}</td></tr>`)
    .join("");
  const ok = await sendEmail({ businessId: inv.business_id, outletId: inv.outlet_id, kind: "invoice" }, inv.email, `Invoice ${inv.number} from ${inv.outlet_name}`, {
    title: `Invoice ${inv.number}`,
    bodyHtml: `<p>${escapeHtml(inv.outlet_name)} &middot; ${fmtDate(inv.date)}</p>
      <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #e4e4e7;margin-top:8px;">${rows}
      <tr><td style="padding:10px 0;border-top:1px solid #e4e4e7;font-weight:700;">Total</td><td style="padding:10px 0;border-top:1px solid #e4e4e7;text-align:right;font-weight:700;">${rm(inv.total_cents)}</td></tr>
      <tr><td style="padding:2px 0;">Paid</td><td style="padding:2px 0;text-align:right;">${rm(inv.paid_cents)}</td></tr>
      <tr><td style="padding:2px 0;">Balance</td><td style="padding:2px 0;text-align:right;">${rm(Math.max(0, inv.total_cents - inv.paid_cents))}</td></tr></table>`,
    ctaLabel: "View invoice",
    ctaUrl: `${appUrl()}/invoice/${inv.id}`,
  });
  if (ok) await q("UPDATE invoices SET emailed_at = now() WHERE id = $1", [inv.id]);
  return ok;
}

/**
 * Mark a payment as received. Safe to call more than once: only the first call has any effect.
 * Confirms the booking, records commission, issues the invoice and tells the customer.
 */
export async function settlePayment(paymentId: string, providerPaymentId = "", method = "") {
  const result = await tx(async (db) => {
    const pay = (
      await db.query<any>(
        "UPDATE payments SET status = 'paid', paid_at = now(), provider_payment_id = $2, method = CASE WHEN $3 <> '' THEN $3 ELSE method END WHERE id = $1 AND status IN ('pending','failed') RETURNING *",
        [paymentId, providerPaymentId, method]
      )
    )[0];
    if (!pay) return null;

    if (pay.purpose === "order") {
      // A package bought before the account exists. Only a waiting order for exactly this amount is marked paid.
      const order = (await db.query<any>("UPDATE plan_orders SET status = 'paid', paid_at = now() WHERE id = $1 AND status = 'pending' AND amount_cents = $2 RETURNING *", [pay.plan_order_id, pay.amount_cents]))[0];
      if (!order) {
        await db.query("UPDATE payments SET status = 'refund_due' WHERE id = $1", [pay.id]);
        return { pay, booking: null, invoice: null, conflict: false, mismatch: true };
      }
      return { pay, booking: null, invoice: null, conflict: false, order };
    }

    if (pay.purpose === "subscription") {
      // Only an open invoice for exactly this amount can be settled. A payment link made before a plan change, or for
      // an invoice since voided, must not buy the new terms: it is flagged for refund instead.
      const inv = (await db.query<any>("UPDATE sub_invoices SET status = 'paid', paid_at = now() WHERE id = $1 AND status = 'due' AND total_cents = $2 RETURNING *", [pay.sub_invoice_id, pay.amount_cents]))[0];
      if (!inv) {
        await db.query("UPDATE payments SET status = 'refund_due' WHERE id = $1", [pay.id]);
        return { pay, booking: null, invoice: null, conflict: false, mismatch: true };
      }
      if (inv.plan !== "exit") {
        await db.query(
          "UPDATE businesses SET status = 'active', current_period_end = GREATEST(COALESCE(current_period_end, now()), $2::timestamptz) WHERE id = $1",
          [inv.business_id, new Date(`${inv.period_end}T16:00:00Z`)]
        );
      }
      return { pay, booking: null, invoice: null, conflict: false, subInvoice: inv };
    }

    // Lock the booking so a hold expiring at this moment cannot slip between the check and the confirmation.
    let booking = (await db.query<any>("SELECT * FROM bookings WHERE id = $1 FOR UPDATE", [pay.booking_id]))[0];
    if (!booking) return { pay, booking: null, invoice: null, conflict: false };
    let conflict = false;
    if (booking.status === "cancelled" || booking.status === "no_show") {
      // Cancelled before the money arrived: do not bring it back, return the money.
      conflict = true;
    } else if (booking.status === "expired") {
      // The hold ran out before the money arrived. Take the slot back if it is still free.
      const need: number[] = [];
      for (let m = booking.start_min; m < booking.end_min; m += 15) need.push(m);
      const taken = await db.query("SELECT 1 FROM booking_slots WHERE resource_id = $1 AND date = $2 AND slot_min = ANY($3) LIMIT 1", [booking.resource_id, booking.date, need]);
      if (taken.length) conflict = true;
      else {
        for (const m of need) await db.query("INSERT INTO booking_slots (resource_id, date, slot_min, booking_id) VALUES ($1,$2,$3,$4)", [booking.resource_id, booking.date, m, booking.id]);
        await db.query("UPDATE bookings SET status = 'expired', cancelled_at = NULL WHERE id = $1", [booking.id]);
        if (booking.promo_code) await db.query("UPDATE promo_codes SET used = used + 1 WHERE outlet_id = $1 AND code = $2", [booking.outlet_id, booking.promo_code]);
      }
    }
    if (conflict) {
      await db.query("UPDATE payments SET status = 'refund_due' WHERE id = $1", [pay.id]);
      return { pay, booking, invoice: null, conflict: true };
    }
    booking = await confirmBooking(db, booking.id, pay.amount_cents);
    await recordCommission(db, pay);
    const cust = booking.customer_id ? (await db.query<any>("SELECT * FROM customers WHERE id = $1", [booking.customer_id]))[0] : null;
    const lines = [{ name: `${booking.service_name} on ${fmtDate(booking.date)} at ${fmtTime(booking.start_min)}`, qty: 1, cents: booking.price_cents - (booking.addons as any[]).reduce((s, a) => s + a.cents, 0) }, ...(booking.addons as any[]).map((a) => ({ name: a.name, qty: 1, cents: a.cents }))];
    const invoice = await createInvoice(db, { businessId: pay.business_id, outletId: pay.outlet_id, customerId: booking.customer_id, bookingId: booking.id, billTo: cust?.name ?? "", email: cust?.email ?? "", lines, paidCents: booking.paid_cents });
    return { pay, booking, invoice, conflict: false, cust };
  });
  if (!result) return null;

  if ((result as any).order) {
    const { emailOrderPaid } = await import("@/lib/orders");
    await emailOrderPaid((result as any).order).catch(() => {});
  } else if ((result as any).subInvoice) {
    await emailSubscriptionReceipt((result as any).subInvoice.id).catch(() => {});
  } else if (result.conflict) {
    await refundPayment(result.pay.id).catch(() => {});
  } else if (result.booking) {
    const { booking, invoice } = result as any;
    const cust = (result as any).cust;
    const { sendBookingConfirmation } = await import("@/lib/messages");
    await sendBookingConfirmation(booking.id).catch(() => {});
    const { notifyVenue } = await import("@/lib/messages");
    await notifyVenue(booking.id, "booked").catch(() => {});
    if (invoice && cust?.email) await emailInvoice(invoice.id).catch(() => {});
    await emit(booking.business_id, "booking.confirmed", { code: booking.code, date: booking.date, start_min: booking.start_min, paid_cents: booking.paid_cents });
  }
  return result;
}

/** Ask HitPay whether a pending payment has gone through. Used when the customer returns before the webhook lands. */
export async function syncPayment(paymentId: string) {
  const pay = await q1<any>("SELECT * FROM payments WHERE id = $1", [paymentId]);
  if (!pay || !['pending', 'failed'].includes(pay.status) || !pay.provider_ref) return pay;
  const keys = pay.purpose === "subscription" || pay.purpose === "order" ? platformKeys() : outletKeysStored(await q1("SELECT * FROM outlets WHERE id = $1", [pay.outlet_id]));
  if (!keys) return pay;
  try {
    const data = await hitpay(keys, `/payment-requests/${pay.provider_ref}`);
    if (data.status === "completed") {
      const p = Array.isArray(data.payments) ? data.payments.find((x: any) => x.status === "succeeded") ?? data.payments[0] : null;
      await settlePayment(pay.id, String(p?.id ?? ""), String(p?.payment_type ?? ""));
    }
  } catch {
    // leave pending; the webhook will settle it
  }
  return q1<any>("SELECT * FROM payments WHERE id = $1", [paymentId]);
}

/** Send an online payment back to the customer through the outlet's gateway. */
export async function refundPayment(paymentId: string) {
  // Claim the payment first, so a double click or two staff at once cannot refund it twice.
  const pay = await q1<any>("UPDATE payments p SET status = 'refunding' FROM payments old WHERE p.id = $1 AND old.id = p.id AND p.status IN ('paid','refund_due') RETURNING p.*, old.status AS was", [paymentId]);
  if (!pay) return false;
  const waiting = async () => {
    await q("UPDATE payments SET status = 'refund_due' WHERE id = $1", [pay.id]);
    if (pay.was === "paid") await notifyRefundDue(pay.business_id, pay.outlet_id, pay.amount_cents);
    return false;
  };
  const keys = outletKeysStored(await q1<any>("SELECT * FROM outlets WHERE id = $1", [pay.outlet_id]));
  if (!keys || !pay.provider_payment_id) return waiting();
  try {
    await hitpay(keys, "/refund", { method: "POST", body: { payment_id: pay.provider_payment_id, amount: (pay.amount_cents / 100).toFixed(2) } });
  } catch {
    return waiting();
  }
  await tx(async (db) => {
    await db.query("UPDATE payments SET status = 'refunded' WHERE id = $1", [pay.id]);
    // Commission already invoiced stays on that invoice; only unbilled commission is removed.
    await creditCommission(db, pay.id);
    if (pay.booking_id) await db.query("UPDATE bookings SET paid_cents = GREATEST(0, paid_cents - $2) WHERE id = $1", [pay.booking_id, pay.amount_cents]);
  });
  return true;
}

/**
 * A refunded payment gives its commission back: commission not yet invoiced is removed,
 * and commission already invoiced is recorded as a credit that comes off the venue's next commission invoice.
 */
export async function creditCommission(db: Queryable, paymentId: string) {
  await db.query("DELETE FROM commissions WHERE payment_id = $1 AND sub_invoice_id IS NULL", [paymentId]);
  await db.query(
    `INSERT INTO commission_credits (business_id, outlet_id, payment_id, cents)
     SELECT business_id, outlet_id, payment_id, fee_cents FROM commissions WHERE payment_id = $1 AND fee_cents > 0
     ON CONFLICT (payment_id) DO NOTHING`,
    [paymentId]
  );
}

/** Start checkout for a subscription invoice, paid to Zylax. */
export async function startSubscriptionPayment(inv: any, email: string, returnTo = "/portal/billing") {
  const keys = platformKeys();
  if (!keys) throw new Error("GATEWAY_INACTIVE");
  const pay = (
    await q<any>(
      "INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date) VALUES ($1,$2,'subscription',$3,true,$4) RETURNING *",
      [inv.business_id, inv.id, inv.total_cents, myNow().date]
    )
  )[0];
  const data = await hitpay(keys, "/payment-requests", {
    method: "POST",
    body: {
      amount: (inv.total_cents / 100).toFixed(2),
      currency: "MYR",
      purpose: `BookItLah subscription ${inv.number}`,
      reference_number: pay.id,
      email: email || undefined,
      redirect_url: `${appUrl()}${returnTo}?paid=${pay.id}`,
      webhook: `${appUrl()}/api/webhooks/hitpay?o=platform`,
    },
  });
  await q("UPDATE payments SET provider_ref = $2, checkout_url = $3 WHERE id = $1", [pay.id, String(data.id), String(data.url)]);
  await q("UPDATE sub_invoices SET checkout_url = $2 WHERE id = $1", [inv.id, String(data.url)]);
  return String(data.url);
}

/** Email the owner a receipt for a paid subscription invoice. */
export async function emailSubscriptionReceipt(subInvoiceId: string) {
  const inv = await q1<any>(
    `SELECT i.*, b.name AS business_name, u.email AS owner_email, u.name AS owner_name
     FROM sub_invoices i JOIN businesses b ON b.id = i.business_id JOIN users u ON u.id = b.owner_user_id WHERE i.id = $1 AND i.status = 'paid'`,
    [subInvoiceId]
  );
  if (!inv?.owner_email) return false;
  const { sendEmail } = await import("@/lib/notify");
  const what = inv.plan === "exit" ? "Early exit fee" : inv.plan === "upgrade" ? "Package upgrade" : inv.plan_cents > 0 ? `BookItLah package, ${inv.period_start} to ${inv.period_end}` : "Commission on online bookings";
  return sendEmail({ businessId: inv.business_id, kind: "subscription_receipt" }, inv.owner_email, `Receipt ${inv.number}: ${rm(inv.total_cents)} received`, {
    title: "Payment received. Thank you.",
    bodyHtml: `<p>Hi ${escapeHtml(inv.owner_name || "there")},</p><p>We have received <strong>${rm(inv.total_cents)}</strong> for ${escapeHtml(inv.business_name)}.</p><p>${escapeHtml(what)}<br>Invoice ${escapeHtml(inv.number)}</p><p>Your receipt is ready to view and print at any time from Billing.</p>`,
    ctaLabel: "View receipt",
    ctaUrl: `${appUrl()}/checkout/receipt/${inv.id}`,
  });
}

/** Start checkout for a package bought before the account exists, paid to Zylax. */
export async function startOrderPayment(order: any) {
  const keys = platformKeys();
  if (!keys) throw new Error("GATEWAY_INACTIVE");
  const pay = (
    await q<any>("INSERT INTO payments (plan_order_id, purpose, amount_cents, online, date) VALUES ($1,'order',$2,true,$3) RETURNING *", [order.id, order.amount_cents, myNow().date])
  )[0];
  await q("UPDATE plan_orders SET payment_id = $2 WHERE id = $1", [order.id, pay.id]);
  const data = await hitpay(keys, "/payment-requests", {
    method: "POST",
    body: {
      amount: (order.amount_cents / 100).toFixed(2),
      currency: "MYR",
      purpose: `BookItLah ${order.plan} package`,
      reference_number: pay.id,
      email: order.email || undefined,
      redirect_url: `${appUrl()}/buy/success?o=${order.token}`,
      webhook: `${appUrl()}/api/webhooks/hitpay?o=platform`,
    },
  });
  await q("UPDATE payments SET provider_ref = $2, checkout_url = $3 WHERE id = $1", [pay.id, String(data.id), String(data.url)]);
  return String(data.url);
}
