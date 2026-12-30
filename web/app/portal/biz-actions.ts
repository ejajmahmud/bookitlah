"use server";

import { rateLimit } from "@/lib/accounts";
import { askAssistant } from "@/lib/ai";
import { changePlan, dropPlanFees, raiseInvoice, runBilling } from "@/lib/billing";
import { exitLaunchEarly, exitMinTermEarly, leaveLaunch, startMinTerm } from "@/lib/launch";
import { q, q1, tx } from "@/lib/db";
import { back, bool, int, str } from "@/lib/form";
import { safeWebhookUrl } from "@/lib/events";
import { sendCampaign } from "@/lib/messages";
import { startSubscriptionPayment, testKeys } from "@/lib/payments";
import { isIndustry } from "@/lib/industries";
import { createOutlet } from "@/lib/onboarding";
import { outletLimit, type PlanId } from "@/lib/plans";
import { audit, portalCtx } from "@/lib/session";
import { myNow, normPhone, parseHhmm, randomToken, seal, sha256, toCents } from "@/lib/util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// ---------- peak pricing ----------
export async function saveRuleAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager", feature: "peak_pricing" });
  const here = "/portal/pricing";
  const name = str(fd, "name", 60);
  const a = parseHhmm(str(fd, "from"));
  const z = parseHhmm(str(fd, "to"));
  const pct = int(fd, "pct", 0);
  const days = fd.getAll("day").map(Number).filter((d) => d >= 0 && d <= 6);
  if (!name || a == null || z == null || z <= a) back(here, { err: "Enter a name and a valid time range." });
  if (!days.length) back(here, { err: "Choose at least one day." });
  if (pct === 0 || pct < -90 || pct > 300) back(here, { err: "Enter a change between -90% and +300%, and not zero." });
  await q("INSERT INTO price_rules (outlet_id, name, days, start_min, end_min, adjust_pct) VALUES ($1,$2,$3,$4,$5,$6)", [ctx.outlet.id, name, JSON.stringify(days), a, z, pct]);
  await audit(ctx, "pricing.rule", `${name} ${pct}%`);
  back(here, { ok: "Pricing rule saved. New bookings use it straight away." });
}

// ---------- growth ----------
export async function campaignAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager", feature: "growth" });
  const here = "/portal/growth";
  const text = str(fd, "text", 300);
  const audience = str(fd, "audience");
  if (text.length < 10) back(here, { err: "Write the offer, at least 10 characters." });
  const cond = audience === "lapsed" ? "AND last_visit_at < now() - interval '21 days'" : audience === "recent" ? "AND last_visit_at > now() - interval '30 days'" : "";
  const customers = await q<any>(
    `SELECT * FROM customers WHERE business_id = $1 AND marketing_ok AND (last_nudge_at IS NULL OR last_nudge_at < now() - interval '3 days') ${cond}
     ORDER BY last_visit_at DESC NULLS LAST LIMIT 100`,
    [ctx.business.id]
  );
  let sent = 0;
  for (const c of customers) if (await sendCampaign(ctx.outlet, ctx.business, c, audience === "lapsed" ? "winback" : "slot_filler", text)) sent++;
  await audit(ctx, "campaign.sent", `${sent} of ${customers.length}: ${text.slice(0, 80)}`);
  back(here, sent ? { ok: `Offer sent to ${sent} customer${sent === 1 ? "" : "s"}.` } : { err: customers.length ? "No messages could be delivered. Check that email or WhatsApp is connected." : "Nobody in that group can be contacted right now. Customers are contacted at most once every 3 days." });
}

export async function savePassAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager", feature: "growth" });
  const name = str(fd, "name", 60);
  if (!name) back("/portal/growth", { err: "Enter a package name." });
  await q("INSERT INTO passes (outlet_id, name, kind, credits, price_cents, valid_days) VALUES ($1,$2,$3,$4,$5,$6)", [ctx.outlet.id, name, str(fd, "kind") === "membership" ? "membership" : "package", Math.max(1, int(fd, "credits", 10)), toCents(str(fd, "price")), Math.max(1, int(fd, "days", 90))]);
  back("/portal/growth", { ok: "Package saved. Sell it from the POS." });
}

export async function useCreditAction(fd: FormData) {
  const ctx = await portalCtx();
  const row = await q1<any>(
    `UPDATE customer_passes cp SET credits_left = credits_left - 1 FROM customers c
     WHERE cp.id = $1 AND c.id = cp.customer_id AND c.business_id = $2 AND cp.credits_left > 0 AND cp.expires_at >= $3 RETURNING cp.credits_left`,
    [str(fd, "id", 60), ctx.business.id, myNow().date]
  );
  back("/portal/growth", row ? { ok: `One credit used. ${row.credits_left} left.` } : { err: "That package has no credits left or has expired." });
}

export async function waitlistDoneAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  await q("UPDATE waitlist SET status = 'closed' WHERE id = $1 AND outlet_id = ANY($2)", [str(fd, "id", 60), ctx.outlets.map((o) => o.id)]);
  back("/portal/growth", { ok: "Removed from the waitlist." });
}

// ---------- WhatsApp ----------
export async function saveOwnerPhoneAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "boss_whatsapp" });
  const phone = normPhone(str(fd, "phone", 30));
  if (phone && (await q1("SELECT 1 FROM businesses WHERE wa_owner_phone = $1 AND id <> $2", [phone, ctx.business.id]))) back("/portal/whatsapp", { err: "That number is already linked to another business." });
  await q("UPDATE businesses SET wa_owner_phone = $2 WHERE id = $1", [ctx.business.id, phone]);
  back("/portal/whatsapp", { ok: phone ? "Owner number saved." : "Owner number removed." });
}

// ---------- AI ----------
export async function askAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager", feature: "ai" });
  const question = str(fd, "q", 1000);
  if (question.length < 3) back("/portal/ai", { err: "Type a question first." });
  if (!(await rateLimit(`ai:${ctx.business.id}`, 40, 3600))) back("/portal/ai", { err: "That is a lot of questions in one hour. Try again a little later." });
  const { answer } = await askAssistant(ctx.business, ctx.outlets, question);
  // A cookie holds about 4,000 bytes. Encode it so it cannot be cut in the middle of a character, and trim the answer to fit.
  let text = answer;
  let value = "";
  do {
    value = Buffer.from(JSON.stringify({ q: question.slice(0, 300), a: text })).toString("base64url");
    text = text.slice(0, Math.floor(text.length * 0.8));
  } while (value.length > 3500 && text.length > 0);
  (await cookies()).set("bkl_ai", value, { path: "/portal/ai", maxAge: 600, httpOnly: true, sameSite: "lax" });
  redirect("/portal/ai");
}

// ---------- outlets ----------
export async function addOutletAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const here = "/portal/outlets";
  const count = (await q1<any>("SELECT COUNT(*)::int AS c FROM outlets WHERE business_id = $1", [ctx.business.id]))!.c;
  if (count >= outletLimit(ctx.business)) back(here, { err: ctx.business.plan === "multi" ? "Your package covers the outlets you have now. Contact us to add more to your quote." : "Your package covers one outlet. Move to Multi-branch to add another." });
  const name = str(fd, "name", 80);
  const industry = str(fd, "industry", 30);
  if (name.length < 2 || !isIndustry(industry)) back(here, { err: "Enter the outlet name and choose its industry." });
  const outlet = await tx((db) => createOutlet(db, ctx.business.id, { name, industry, area: str(fd, "area", 60), address: str(fd, "address", 200), phone: str(fd, "phone", 30), units: int(fd, "units", 2) }));
  await audit(ctx, "outlet.created", name);
  (await cookies()).set("bkl_outlet", outlet.id, { path: "/", maxAge: 31536000, sameSite: "lax", httpOnly: true });
  back("/portal/settings", { ok: `${name} created. Check its details, then publish it.` });
}

// ---------- developers ----------
export async function createKeyAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "api" });
  const key = `bkl_${randomToken(24)}`;
  await q("INSERT INTO api_keys (business_id, name, prefix, key_hash) VALUES ($1,$2,$3,$4)", [ctx.business.id, str(fd, "name", 60) || "API key", key.slice(0, 10), sha256(key)]);
  await audit(ctx, "api.key_created");
  (await cookies()).set("bkl_newkey", key, { path: "/portal/developers", maxAge: 120, httpOnly: true, sameSite: "strict" });
  redirect("/portal/developers");
}

export async function revokeKeyAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "api" });
  await q("DELETE FROM api_keys WHERE id = $1 AND business_id = $2", [str(fd, "id", 60), ctx.business.id]);
  await audit(ctx, "api.key_revoked");
  back("/portal/developers", { ok: "Key revoked." });
}

export async function addWebhookAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "api" });
  const url = str(fd, "url", 300);
  const ok = await safeWebhookUrl(url);
  if (!ok) back("/portal/developers", { err: "Enter a public https address." });
  await q("INSERT INTO webhook_endpoints (business_id, url, secret) VALUES ($1,$2,$3)", [ctx.business.id, url, `whsec_${randomToken(20)}`]);
  back("/portal/developers", { ok: "Webhook added." });
}

export async function removeWebhookAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "api" });
  await q("DELETE FROM webhook_endpoints WHERE id = $1 AND business_id = $2", [str(fd, "id", 60), ctx.business.id]);
  back("/portal/developers", { ok: "Webhook removed." });
}

// ---------- settings ----------
export async function saveOutletAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const name = str(fd, "name", 80);
  if (name.length < 2) back("/portal/settings", { err: "Enter the outlet name." });
  const lat = Number(str(fd, "lat"));
  const lng = Number(str(fd, "lng"));
  const image = str(fd, "cover_image", 300);
  if (image && !/^(https:\/\/|\/images\/|\/api\/files\/)/.test(image)) back("/portal/settings", { err: "The photo must be an https address." });
  const review = str(fd, "google_review_url", 300);
  if (review && !review.startsWith("https://")) back("/portal/settings", { err: "The Google review link must start with https://." });
  await q(
    `UPDATE outlets SET name=$2, area=$3, address=$4, phone=$5, description=$6, cover_image=$7, lat=$8, lng=$9, google_review_url=$10, published=$11,
       deposit_type=$12, deposit_value=$13, cancel_hours=$14, notify_email=$15 WHERE id=$1`,
    [ctx.outlet.id, name, str(fd, "area", 60), str(fd, "address", 200), str(fd, "phone", 30), str(fd, "description", 1000), image || ctx.outlet.cover_image,
      str(fd, "lat") && Number.isFinite(lat) ? lat : null, str(fd, "lng") && Number.isFinite(lng) ? lng : null, review, bool(fd, "published"),
      str(fd, "deposit_type") === "fixed" ? "fixed" : "percent", Math.max(0, Math.min(str(fd, "deposit_type") === "fixed" ? 10000 : 100, int(fd, "deposit_value", 50))), Math.max(0, Math.min(168, int(fd, "cancel_hours", 12))), bool(fd, "notify_email")]
  );
  await audit(ctx, "outlet.updated");
  back("/portal/settings", { ok: "Outlet saved." });
}

const MAX_PHOTO = 4 * 1024 * 1024;

/** Work out the image type from the file's first bytes, not from what the browser claims. */
function sniffImage(b: Buffer) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function uploadPhotoAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) back("/portal/settings", { err: "Choose a photo first." });
  if (file.size > MAX_PHOTO) back("/portal/settings", { err: "That photo is larger than 4 MB. Choose a smaller one." });
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) back("/portal/settings", { err: "Use a JPEG, PNG or WebP photo." });
  const row = await q1<any>("INSERT INTO files (business_id, mime, bytes, size) VALUES ($1,$2,$3,$4) RETURNING id", [ctx.business.id, mime, bytes, bytes.length]);
  await q("UPDATE outlets SET cover_image = $2 WHERE id = $1", [ctx.outlet.id, `/api/files/${row.id}`]);
  await dropUnusedFiles(ctx.business.id);
  await audit(ctx, "outlet.photo");
  back("/portal/settings", { ok: "Photo updated." });
}

/** Uploaded images that no outlet points at any more. */
async function dropUnusedFiles(businessId: string) {
  await q("DELETE FROM files f WHERE f.business_id = $1 AND NOT EXISTS (SELECT 1 FROM outlets o WHERE o.business_id = $1 AND (o.cover_image = '/api/files/' || f.id OR o.duitnow_qr = '/api/files/' || f.id)) AND NOT EXISTS (SELECT 1 FROM rental_items ri JOIN outlets ro ON ro.id = ri.outlet_id WHERE ro.business_id = $1 AND ri.image = '/api/files/' || f.id)", [businessId]);
}

/** The venue's own DuitNow QR, shown on the counter screen for the customer to scan. */
export async function uploadCounterQrAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const here = "/portal/settings";
  if (str(fd, "remove") === "1") {
    await q("UPDATE outlets SET duitnow_qr = '' WHERE id = $1", [ctx.outlet.id]);
    await dropUnusedFiles(ctx.business.id);
    await audit(ctx, "outlet.counter_qr_removed");
    back(here, { ok: "DuitNow QR removed." });
  }
  const file = fd.get("qr");
  if (!(file instanceof File) || file.size === 0) back(here, { err: "Choose your DuitNow QR image first." });
  if (file.size > MAX_PHOTO) back(here, { err: "That image is larger than 4 MB. Choose a smaller one." });
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) back(here, { err: "Use a JPEG, PNG or WebP image." });
  const row = await q1<any>("INSERT INTO files (business_id, mime, bytes, size) VALUES ($1,$2,$3,$4) RETURNING id", [ctx.business.id, mime, bytes, bytes.length]);
  await q("UPDATE outlets SET duitnow_qr = $2 WHERE id = $1", [ctx.outlet.id, `/api/files/${row.id}`]);
  await dropUnusedFiles(ctx.business.id);
  await audit(ctx, "outlet.counter_qr");
  back(here, { ok: "DuitNow QR saved. It now shows on the counter screen when you choose DuitNow QR." });
}

export async function saveGatewayAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const here = "/portal/settings";
  if (str(fd, "off") === "1") {
    await q("UPDATE outlets SET gateway_active = false WHERE id = $1", [ctx.outlet.id]);
    await audit(ctx, "gateway.off");
    back(here, { ok: "Online deposits are off. Customers now pay at the counter." });
  }
  const apiKey = str(fd, "api_key", 300);
  const salt = str(fd, "salt", 300);
  if (!apiKey || !salt) back(here, { err: "Enter both the API key and the salt from your HitPay dashboard." });
  if (!(await testKeys({ apiKey, salt }))) back(here, { err: "HitPay did not accept that API key. Copy it again from HitPay, under Payment Gateway, API Keys." });
  await q("UPDATE outlets SET hitpay_key_enc = $2, hitpay_salt_enc = $3, gateway_active = true WHERE id = $1", [ctx.outlet.id, seal(apiKey), seal(salt)]);
  await audit(ctx, "gateway.on");
  back(here, { ok: "Payment gateway connected. Customers now pay their deposit online." });
}

export async function rotateFeedAction() {
  const ctx = await portalCtx({ minRole: "manager" });
  await q("UPDATE outlets SET ics_token = $2 WHERE id = $1", [ctx.outlet.id, randomToken(16)]);
  back("/portal/settings", { ok: "Calendar link replaced. The old link no longer works." });
}

// ---------- billing ----------
export async function changePlanAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const plan = str(fd, "plan") as PlanId;
  const cycle = str(fd, "cycle") === "yearly" ? "yearly" : "monthly";
  if (!["starter", "pro", "multi"].includes(plan)) back("/portal/billing", { err: "Choose a package." });
  const outlets = (await q1<any>("SELECT COUNT(*)::int AS c FROM outlets WHERE business_id = $1", [ctx.business.id]))!.c;
  if (plan !== "multi" && outlets > 1) back("/portal/billing", { err: "Starter and Pro cover one outlet. You have more than one, so Multi-branch is the package that fits." });
  if (plan === "starter") {
    const staff = (await q1<any>("SELECT COUNT(*)::int AS c FROM members WHERE business_id = $1 AND active AND role <> 'owner'", [ctx.business.id]))!.c;
    if (staff > 5) back("/portal/billing", { err: `Starter covers up to 5 staff accounts and you have ${staff}. Remove some first, or stay on Pro.` });
  }
  if (ctx.business.plan === "launch") {
    if (plan !== "starter" && plan !== "pro") back("/portal/billing", { err: "Choose Starter or Pro. For Multi-branch, contact us for a quote." });
    if (str(fd, "confirm_leave") !== "on") back("/portal/billing", { err: "Tick the box to confirm you are leaving the founding venue offer. This cannot be reversed." });
    await leaveLaunch(ctx.business.id, plan, "now");
    await q("UPDATE businesses SET billing_cycle = $2 WHERE id = $1", [ctx.business.id, cycle]);
    const minMonths = await startMinTerm(ctx.business.id);
    await runBilling();
    await audit(ctx, "launch.left_early", `moved to ${plan} ${cycle}${minMonths ? `, minimum ${minMonths} months` : ""}`);
    back("/portal/billing", { ok: `You are now on a paid package with the 2% rate. Your first invoice is ready below.${minMonths ? ` The minimum period is ${minMonths} months from today.` : ""}` });
  }
  const how = await changePlan(ctx.business.id, plan, cycle);
  await audit(ctx, "plan.changed", `${plan} ${cycle} (${how})`);
  back("/portal/billing", { ok: how === "next_period" ? "Noted. The change applies from your next invoice; you keep your current package until then." : how === "upgrade_invoiced" ? "Package upgraded. An invoice for the difference over the rest of this period is ready below." : "Package updated." });
}

export async function nextPlanAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const plan = str(fd, "next") === "starter" ? "starter" : "pro";
  await q("UPDATE businesses SET next_plan = $2 WHERE id = $1 AND plan = 'launch'", [ctx.business.id, plan]);
  await audit(ctx, "launch.next_plan", plan);
  back("/portal/billing", { ok: `Noted. When your free year ends you move to ${plan === "pro" ? "Pro" : "Starter"}.` });
}

export async function payInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  let inv = await q1<any>("SELECT * FROM sub_invoices WHERE id = $1 AND business_id = $2 AND status = 'due'", [str(fd, "id", 60), ctx.business.id]);
  if (!inv && str(fd, "new") === "1") inv = await raiseInvoice(ctx.business);
  if (!inv) back("/portal/billing", { err: "There is no invoice to pay." });
  let url: string;
  try {
    url = await startSubscriptionPayment(inv, ctx.user.email);
  } catch {
    back("/portal/billing", { err: "The payment page could not be opened. Please try again, or contact us on 012-510 9716." });
  }
  redirect(url);
}

export async function cancelSubscriptionAction() {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  if (ctx.business.plan === "launch") {
    const out = await exitLaunchEarly(ctx.business.id);
    await audit(ctx, "launch.exit_early", out ? `${out.months} months left, exit fee ${out.fee} sen, invoice ${out.invoice.number}` : "");
    back("/portal/billing", { ok: out && out.invoice.total_cents > 0 ? `Your agreement is ended. Invoice ${out.invoice.number} covers the early exit fee for ${out.months} month${out.months === 1 ? "" : "s"} and any commission due. If you are leaving because of a fault in BookItLah, contact us and we will review the fee.` : "Your agreement is ended." });
  }
  if (ctx.business.status === "cancelled") back("/portal/billing", { ok: "Your subscription is already cancelled." });
  // A cancelled subscription must never be charged again.
  await (await import("@/lib/autopay")).stopAutopay(ctx.business.id);
  await q("UPDATE businesses SET status = 'cancelled', pending_plan = NULL, pending_cycle = NULL WHERE id = $1", [ctx.business.id]);
  // The subscription fee is dropped, but commission already earned and an early exit fee stay payable.
  await dropPlanFees(ctx.business.id);
  const owed = await exitMinTermEarly(ctx.business.id);
  await audit(ctx, "subscription.cancelled", owed ? `inside the minimum period: ${owed.months} months, ${owed.fee} sen, invoice ${owed.invoice.number}` : "");
  back("/portal/billing", { ok: owed ? `Your subscription is cancelled. Invoice ${owed.invoice.number} covers the ${owed.months} month${owed.months === 1 ? "" : "s"} left in your minimum period.` : "Your subscription is cancelled. Your data is kept, and you can restart anytime." });
}

/** Auto-renew: send the owner to HitPay to save a card. */
export async function autopayStartAction() {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const { startAutopay } = await import("@/lib/autopay");
  let url: string;
  try {
    url = await startAutopay(ctx.business, { email: ctx.user.email, name: ctx.user.name });
  } catch {
    back("/portal/billing", { err: "The card page could not be opened. Please try again in a minute. Your invoices can still be paid by hand." });
  }
  await audit(ctx, "autopay.started");
  redirect(url);
}

/** Auto-renew: switch it off and drop the saved card. */
export async function autopayStopAction() {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const { stopAutopay } = await import("@/lib/autopay");
  await stopAutopay(ctx.business.id);
  await audit(ctx, "autopay.stopped");
  back("/portal/billing", { ok: "Auto-renew is off and your card is removed. Each invoice will wait for you to pay it from this page." });
}
