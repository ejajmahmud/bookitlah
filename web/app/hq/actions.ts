"use server";

import { dropPlanFees, raiseInvoice } from "@/lib/billing";
import { q, q1 } from "@/lib/db";
import { back, int, str } from "@/lib/form";
import { posProvider } from "@/lib/integrations";
import { enrolLaunch, leaveLaunch, setSetting, waiveExitFee } from "@/lib/launch";
import { sendEmail } from "@/lib/notify";
import type { PlanId } from "@/lib/plans";
import { audit, requireHq } from "@/lib/session";
import { toCents } from "@/lib/util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function impersonateAction(fd: FormData) {
  const user = await requireHq();
  const b = await q1<any>("SELECT id, name FROM businesses WHERE id = $1", [str(fd, "id", 60)]);
  if (!b) back("/hq", { err: "Business not found." });
  await audit({ user }, "hq.view_as", `Zylax HQ opened the portal of ${b.name}`, b.id);
  (await cookies()).set("bkl_imp", b.id, { path: "/", maxAge: 3600, httpOnly: true, sameSite: "lax" });
  redirect("/portal");
}

export async function updateBusinessAction(fd: FormData) {
  const user = await requireHq();
  const id = str(fd, "id", 60);
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [id]);
  if (!b) back("/hq", { err: "Business not found." });
  const here = `/hq?b=${id}`;
  const op = str(fd, "op");
  if (op === "plan") {
    const plan = str(fd, "plan") as PlanId;
    if (plan === "launch") {
      if (b.plan === "launch") back(here, { err: "This business is already a founding venue." });
      const signer = str(fd, "signer", 80);
      if (signer.length < 3) back(here, { err: "Enter the name of the person who signed the agreement for the venue." });
      const outlet = await q1<any>("SELECT category FROM outlets WHERE business_id = $1 ORDER BY created_at LIMIT 1", [id]);
      await enrolLaunch({ businessId: id, category: outlet?.category ?? "other", signerName: signer, signerEmail: "", userId: null, ip: "recorded by Zylax HQ", override: true });
      await audit({ user }, "hq.launch_enrolled", `Founding venue place given by HQ; agreement signed by ${signer}`, id);
      back(here, { ok: `${b.name} is now a founding venue for 12 months.` });
    }
    if (b.plan === "launch") {
      if (plan !== "starter" && plan !== "pro") back(here, { err: "Move a founding venue to Starter or Pro first." });
      await leaveLaunch(id, plan, "trial");
      await audit({ user }, "hq.launch_removed", `moved to ${plan} with a 14 day trial`, id);
      back(here, { ok: `${b.name} left the founding venue offer and is on a 14-day ${plan} trial.` });
    }
    if (!["starter", "pro", "multi"].includes(plan)) back(here, { err: "Choose a package." });
    await q("UPDATE businesses SET plan = $2, billing_cycle = $3, pending_plan = NULL, pending_cycle = NULL WHERE id = $1", [id, plan, plan === "multi" ? "monthly" : str(fd, "cycle") === "yearly" ? "yearly" : "monthly"]);
    const custom = str(fd, "custom", 12);
    await q("UPDATE businesses SET extra_outlets = $2, custom_price_cents = $3 WHERE id = $1", [id, Math.max(0, int(fd, "extra", 0)), custom ? toCents(custom) : null]);
    await audit({ user }, "hq.plan", `${plan}, extra outlets ${int(fd, "extra", 0)}, custom price ${custom || "none"}`, id);
    back(here, { ok: "Package updated." });
  }
  if (op === "extend") {
    const days = Math.max(1, Math.min(90, int(fd, "days", 14)));
    await q("UPDATE businesses SET status = 'trial', trial_ends_at = GREATEST(COALESCE(trial_ends_at, now()), now()) + ($2 || ' days')::interval WHERE id = $1", [id, String(days)]);
    await dropPlanFees(id);
    await audit({ user }, "hq.trial_extended", `${days} days`, id);
    back(here, { ok: `Trial extended by ${days} days.` });
  }
  if (op === "suspend" || op === "activate") {
    await q("UPDATE businesses SET status = $2, current_period_end = CASE WHEN $2 = 'active' THEN GREATEST(COALESCE(current_period_end, now()), now() + interval '30 days') ELSE current_period_end END WHERE id = $1", [id, op === "suspend" ? "suspended" : "active"]);
    await audit({ user }, `hq.${op}`, "", id);
    back(here, { ok: op === "suspend" ? "Account suspended." : "Account activated for 30 days." });
  }
  if (op === "waive_exit") {
    const reason = str(fd, "reason", 200);
    if (reason.length < 5) back(here, { err: "Say why the exit fee is waived, for the record." });
    const inv = await waiveExitFee(str(fd, "invoice", 60));
    if (!inv) back(here, { err: "No open early exit invoice with that id." });
    await audit({ user }, "hq.exit_fee_waived", `${inv.number}: ${reason}`, id);
    back(here, { ok: `Early exit fee waived on ${inv.number}.` });
  }
  if (op === "invoice") {
    const inv = await raiseInvoice(b);
    await audit({ user }, "hq.invoice_raised", inv.number, id);
    back(here, { ok: `Invoice ${inv.number} is open for ${b.name}.` });
  }
  if (op === "mark_paid") {
    const inv = await q1<any>("UPDATE sub_invoices SET status = 'paid', paid_at = now() WHERE id = $1 AND business_id = $2 AND status = 'due' RETURNING *", [str(fd, "invoice", 60), id]);
    if (!inv) back(here, { err: "No open invoice with that id." });
    if (inv.plan === "exit") {
      await audit({ user }, "hq.invoice_marked_paid", `${inv.number} early exit fee (paid outside the gateway)`, id);
      back(here, { ok: `${inv.number} marked as paid.` });
    }
    await q("UPDATE businesses SET status = 'active', current_period_end = GREATEST(COALESCE(current_period_end, now()), $2::timestamptz) WHERE id = $1", [id, new Date(`${inv.period_end}T16:00:00Z`)]);
    await audit({ user }, "hq.invoice_marked_paid", `${inv.number} (paid outside the gateway)`, id);
    back(here, { ok: `${inv.number} marked as paid.` });
  }
  back(here);
}

export async function setPublishedAction(fd: FormData) {
  const user = await requireHq();
  const o = await q1<any>("UPDATE outlets SET published = $2 WHERE id = $1 RETURNING name, business_id", [str(fd, "id", 60), str(fd, "to") === "1"]);
  if (o) await audit({ user }, "hq.outlet_published", `${o.name}: ${str(fd, "to") === "1" ? "published" : "hidden"}`, o.business_id);
  back(`/hq?b=${o?.business_id ?? ""}`, { ok: "Outlet updated." });
}

/** Commission on bookings a walk-in pays through the counter QR. Empty means the venue's standard terms. */
export async function counterQrSettingAction(fd: FormData) {
  const user = await requireHq();
  const raw = str(fd, "pct", 6).trim();
  const pct = Number(raw);
  if (raw !== "" && (!Number.isFinite(pct) || pct < 0 || pct > 20)) back("/hq", { err: "Enter a rate from 0 to 20, or leave it empty for standard terms." });
  await setSetting("counter_qr_commission_pct", raw === "" ? "" : String(pct));
  await audit({ user }, "hq.counter_qr_commission", raw === "" ? "standard terms" : `${pct}%`);
  back("/hq", { ok: "Counter QR commission updated. It applies to payments from now on." });
}

/** Switch the demo POS connection on or off for one business. It uses a simulated till; no outside POS is called. */
export async function posDemoAction(fd: FormData) {
  const user = await requireHq();
  const b = await q1<any>("SELECT id, name FROM businesses WHERE id = $1", [str(fd, "business", 60)]);
  const provider = posProvider(str(fd, "provider", 20));
  if (!b || !provider || provider.key === "other") back("/hq", { err: "Choose a business and a POS." });
  if (str(fd, "to") === "1") {
    await q("INSERT INTO pos_connections (business_id, provider) VALUES ($1,$2) ON CONFLICT (business_id) DO UPDATE SET provider = EXCLUDED.provider", [b.id, provider.key]);
  } else {
    await q("DELETE FROM pos_orders WHERE business_id = $1", [b.id]);
    await q("DELETE FROM pos_connections WHERE business_id = $1", [b.id]);
  }
  await audit({ user }, "hq.pos_demo", `${provider.name}: ${str(fd, "to") === "1" ? "on" : "off"}`, b.id);
  back("/hq", { ok: `Demo POS connection ${str(fd, "to") === "1" ? "switched on" : "removed"} for ${b.name}.` });
}

export async function launchSettingAction(fd: FormData) {
  const user = await requireHq();
  const op = str(fd, "op");
  if (op === "open" || op === "close") await setSetting("launch_open", op === "open" ? "1" : "0");
  if (op === "round1" || op === "round2") await setSetting("launch_round", op === "round2" ? "2" : "1");
  if (op === "minterm") await setSetting("launch_min_paid_months", String(Math.max(0, Math.min(24, int(fd, "months", 0)))));
  await audit({ user }, "hq.launch_setting", op);
  back("/hq", { ok: "Founding venue offer updated." });
}

/** Give a quiet venue's free place to someone else: it moves to a 14 day Starter trial on standard terms. */
export async function releasePlaceAction(fd: FormData) {
  const user = await requireHq();
  const b = await q1<any>("SELECT b.*, u.email AS owner_email FROM businesses b JOIN users u ON u.id = b.owner_user_id WHERE b.id = $1 AND b.plan = 'launch'", [str(fd, "id", 60)]);
  if (!b) back("/hq", { err: "That business is not a founding venue." });
  await leaveLaunch(b.id, "starter", "trial");
  await audit({ user }, "hq.launch_released", "No paid online booking in 60 days; place released", b.id);
  await sendEmail({ businessId: b.id, kind: "launch_released" }, b.owner_email, "Your founding venue place has been released", {
    title: "Your founding venue place has been released",
    bodyHtml: "<p>Your booking page had no paid online booking for 60 days, so under the Founding Venue Agreement your free place has gone to another venue.</p><p>Your account and data are unchanged. You are now on a 14-day Starter trial, after which Starter is RM79 a month with 2% commission capped at RM100 per outlet. Reply to this email if you would like to talk it through.</p>",
  }).catch(() => {});
  back("/hq", { ok: `${b.name}: place released, now on a 14-day Starter trial.` });
}

export async function markReturnedAction(fd: FormData) {
  const user = await requireHq();
  const pay = await q1<any>("UPDATE payments SET status = 'refunded' WHERE id = $1 AND purpose IN ('subscription','order') AND status = 'refund_due' RETURNING business_id, amount_cents", [str(fd, "id", 60)]);
  if (pay) await audit({ user }, "hq.subscription_payment_returned", `${pay.amount_cents} sen`, pay.business_id);
  back("/hq", pay ? { ok: "Marked as returned." } : { err: "That payment is no longer waiting." });
}
