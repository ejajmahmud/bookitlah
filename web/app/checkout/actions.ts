"use server";

import { changePlan, raiseInvoice } from "@/lib/billing";
import { q1 } from "@/lib/db";
import { back, str } from "@/lib/form";
import { platformKeys, settlePayment, startSubscriptionPayment } from "@/lib/payments";
import type { PlanId } from "@/lib/plans";
import { audit, portalCtx } from "@/lib/session";
import { myNow } from "@/lib/util";
import { redirect } from "next/navigation";

const BUYABLE = ["unpaid", "trial", "cancelled", "suspended", "past_due"];

/** Change the package or how often to pay, before paying. */
export async function checkoutPlanAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  if (ctx.business.status !== "unpaid") redirect("/portal/billing");
  const plan = str(fd, "plan", 10);
  if (!["starter", "pro", "multi"].includes(plan)) back("/checkout", { err: "Choose a package." });
  await changePlan(ctx.business.id, plan as PlanId, str(fd, "cycle", 10) === "yearly" ? "yearly" : "monthly");
  redirect("/checkout");
}

/** Open the payment page for the invoice that is due, raising the first one if there is none yet. */
export async function checkoutPayAction() {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  if (!BUYABLE.includes(ctx.business.status)) redirect("/portal/billing");
  let inv = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND status = 'due' ORDER BY created_at LIMIT 1", [ctx.business.id]);
  if (!inv) inv = await raiseInvoice(ctx.business);
  if (!inv || inv.total_cents <= 0) back("/checkout", { err: "There is nothing to pay right now." });
  let url: string;
  // Local development has no gateway keys. There, and never in production, the payment is settled on the spot so the
  // success and receipt pages can be checked.
  if (process.env.NODE_ENV !== "production" && !platformKeys()) {
    const pay = await q1<any>("INSERT INTO payments (business_id, sub_invoice_id, purpose, amount_cents, online, date, provider_ref) VALUES ($1,$2,'subscription',$3,true,$4,'') RETURNING id", [ctx.business.id, inv.id, inv.total_cents, myNow().date]);
    await settlePayment(pay!.id, "local-test", "duitnow_qr");
    redirect(`/checkout/success?paid=${pay!.id}`);
  }
  try {
    url = await startSubscriptionPayment(inv, ctx.user.email, "/checkout/success");
  } catch {
    back("/checkout", { err: "The payment page could not be opened. Please try again in a minute, or WhatsApp us on 012-510 9716." });
  }
  await audit(ctx, "checkout.started", `${inv.number}, ${inv.total_cents} sen`);
  redirect(url);
}
