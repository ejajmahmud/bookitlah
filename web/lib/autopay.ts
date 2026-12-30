import { q, q1 } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { hitpay, platformKeys, settlePayment } from "@/lib/payments";
import { appUrl, escapeHtml, myNow, rm } from "@/lib/util";

/**
 * Auto-renew: the owner saves a card with HitPay once, and each new subscription invoice is charged to it.
 * It is optional. With it off, or when a charge fails, the invoice is paid by hand from Billing as before.
 * BookItLah never sees or stores the card number: HitPay holds the card and gives back a reference.
 */

const local = () => process.env.NODE_ENV !== "production" && !platformKeys();

/** The calls to HitPay. Tests replace these; local development without gateway keys gets a pretend card. */
export const gateway = {
  /** Open a page where the owner saves a card. The amount is shown to them only; nothing is charged here. */
  async create(input: { email: string; name: string; reference: string; redirectUrl: string }): Promise<{ id: string; url: string }> {
    if (local()) return { id: `local_${input.reference}`, url: input.redirectUrl };
    const data = await hitpay(platformKeys()!, "/recurring-billing", {
      method: "POST",
      body: { name: "BookItLah auto-renew", description: `Card on file for ${input.name}`.slice(0, 200), customer_email: input.email, customer_name: input.name, amount: "1.00", currency: "MYR", save_payment_method: "true", save_card: "true", payment_methods: ["card"], redirect_url: input.redirectUrl, reference: input.reference, send_email: "false" },
    });
    return { id: String(data.id), url: String(data.url) };
  },
  /** The saved card, or null while none is attached. */
  async card(id: string): Promise<{ brand: string; last4: string } | null> {
    if (local()) return { brand: "test card", last4: "4242" };
    const data = await hitpay(platformKeys()!, `/recurring-billing/${id}`);
    const c = data?.payment_method?.card;
    return c?.last4 ? { brand: String(c.brand ?? "card"), last4: String(c.last4) } : null;
  },
  async charge(id: string, cents: number): Promise<{ ok: boolean; paymentId: string; status: string }> {
    if (local()) return { ok: true, paymentId: "local-test", status: "succeeded" };
    const data = await hitpay(platformKeys()!, `/charge/recurring-billing/${id}`, { method: "POST", body: { amount: (cents / 100).toFixed(2), currency: "MYR" } });
    return { ok: data?.status === "succeeded", paymentId: String(data?.payment_id ?? ""), status: String(data?.status ?? "") };
  },
  async cancel(id: string): Promise<void> {
    if (local()) return;
    await hitpay(platformKeys()!, `/recurring-billing/${id}`, { method: "DELETE" });
  },
};

export function autopayAvailable() {
  return Boolean(platformKeys()) || local();
}

export function autopayOn(b: { autopay_status?: string; autopay_id?: string | null }) {
  return b.autopay_status === "active" && Boolean(b.autopay_id);
}

/** Begin saving a card. Returns the HitPay page to send the owner to. */
export async function startAutopay(business: any, owner: { email: string; name: string }) {
  if (!autopayAvailable()) throw new Error("GATEWAY_INACTIVE");
  const made = await gateway.create({ email: owner.email, name: business.name, reference: business.id, redirectUrl: `${appUrl()}/portal/billing?autopay=1` });
  // Replacing a card: the old reference is dropped, and auto-renew is on again once the new card is confirmed.
  if (business.autopay_id) await gateway.cancel(business.autopay_id).catch(() => {});
  await q("UPDATE businesses SET autopay_id = $2, autopay_status = 'pending', autopay_card = '' WHERE id = $1", [business.id, made.id]);
  return made.url;
}

/** After the owner returns from HitPay: switch auto-renew on once HitPay confirms a card is saved. */
export async function confirmAutopay(businessId: string) {
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [businessId]);
  if (!b?.autopay_id || b.autopay_status === "active") return b;
  const card = await gateway.card(b.autopay_id).catch(() => null);
  if (!card) return b;
  return q1<any>("UPDATE businesses SET autopay_status = 'active', autopay_card = $2 WHERE id = $1 RETURNING *", [b.id, `${card.brand} ending ${card.last4}`]);
}

/** Switch auto-renew off and ask HitPay to drop the card reference. Invoices go back to being paid by hand. */
export async function stopAutopay(businessId: string) {
  const b = await q1<any>("SELECT autopay_id FROM businesses WHERE id = $1", [businessId]);
  if (b?.autopay_id) await gateway.cancel(b.autopay_id).catch(() => {});
  await q("UPDATE businesses SET autopay_id = NULL, autopay_status = '', autopay_card = '' WHERE id = $1", [businessId]);
}

/**
 * Charge a due invoice to the saved card. Each invoice is tried once, so a declined card is never hit again and again.
 * Returns "paid", "failed", or "skipped" when auto-renew does not apply.
 */
export async function chargeInvoice(invoiceId: string): Promise<"paid" | "failed" | "skipped"> {
  const inv = await q1<any>("SELECT i.*, b.autopay_id, b.autopay_status, b.autopay_card, b.name AS business_name FROM sub_invoices i JOIN businesses b ON b.id = i.business_id WHERE i.id = $1", [invoiceId]);
  // An early exit fee is never taken from the card: it can be disputed and waived.
  if (!inv || inv.status !== "due" || inv.total_cents <= 0 || inv.plan === "exit" || !autopayOn(inv)) return "skipped";
  const claimed = await q1<any>("UPDATE sub_invoices SET autopay_tried_at = now() WHERE id = $1 AND status = 'due' AND autopay_tried_at IS NULL RETURNING id", [inv.id]);
  if (!claimed) return "skipped";
  const pay = (await q1<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date, provider_ref, method) VALUES ($1,$2,'subscription',$3,true,$4,$5,'card') RETURNING *", [inv.business_id, inv.id, inv.total_cents, myNow().date, `auto:${inv.autopay_id}`]))!;
  let res: { ok: boolean; paymentId: string; status: string };
  try {
    res = await gateway.charge(inv.autopay_id, inv.total_cents);
  } catch (err) {
    res = { ok: false, paymentId: "", status: (err as Error).message.slice(0, 120) };
  }
  if (res.ok) {
    await settlePayment(pay.id, res.paymentId, "card");
    return "paid";
  }
  await q("UPDATE payments SET status = 'failed' WHERE id = $1 AND status = 'pending'", [pay.id]);
  await q("UPDATE businesses SET autopay_status = 'failed' WHERE id = $1", [inv.business_id]);
  const owner = await q1<any>("SELECT u.email, u.name FROM businesses b JOIN users u ON u.id = b.owner_user_id WHERE b.id = $1", [inv.business_id]);
  if (owner?.email) {
    await sendEmail({ businessId: inv.business_id, kind: "autopay_failed" }, owner.email, `We could not charge your card for invoice ${inv.number}`, {
      title: "Your card was not charged",
      bodyHtml: `<p>Hi ${escapeHtml(owner.name || "there")},</p><p>Auto-renew tried to charge <strong>${rm(inv.total_cents)}</strong> for ${escapeHtml(inv.business_name)} to your ${escapeHtml(inv.autopay_card || "saved card")}, and the bank did not approve it. Nothing was taken.</p><p>Please pay invoice ${escapeHtml(inv.number)} from Billing by <strong>${escapeHtml(inv.due_date)}</strong>, by DuitNow QR, FPX or card. You can save a new card there too. We will not try this card again for this invoice.</p>`,
      ctaLabel: "Pay from Billing",
      ctaUrl: `${appUrl()}/portal/billing`,
    }).catch(() => {});
  }
  return "failed";
}
