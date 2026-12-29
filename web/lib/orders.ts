import { q1 } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { PLANS, planPriceCents } from "@/lib/plans";
import { appUrl, escapeHtml, randomToken, rm } from "@/lib/util";

export const BUY_PLANS = ["starter", "pro", "multi"] as const;
export type BuyPlan = (typeof BUY_PLANS)[number];

export function orderPriceCents(plan: string, cycle: string) {
  return planPriceCents({ plan, billing_cycle: cycle === "yearly" && plan !== "multi" ? "yearly" : "monthly" } as any);
}

/** A package chosen on the buy page. It is paid first; the account and the business are created after. */
export async function createOrder(input: { email: string; plan: string; cycle: string }) {
  const plan = (BUY_PLANS as readonly string[]).includes(input.plan) ? input.plan : "starter";
  const cycle = input.cycle === "yearly" && plan !== "multi" ? "yearly" : "monthly";
  return (await q1<any>("INSERT INTO plan_orders (token, email, plan, cycle, amount_cents) VALUES ($1,$2,$3,$4,$5) RETURNING *", [randomToken(24), input.email.toLowerCase(), plan, cycle, orderPriceCents(plan, cycle)]))!;
}

export async function orderByToken(token: string) {
  if (!token || token.length > 80) return null;
  return q1<any>("SELECT * FROM plan_orders WHERE token = $1", [token]);
}

/** Where a paid order continues: sign in if the email already has an account, otherwise create one. */
export function orderNextUrl(order: { token: string }, hasAccount: boolean) {
  const next = `/onboarding?order=${order.token}`;
  return hasAccount ? `/auth/login?next=${encodeURIComponent(next)}` : `/auth/register?as=business&order=${order.token}`;
}

/** Tell the buyer the money arrived and give them the link to finish, in case they closed the page. */
export async function emailOrderPaid(order: any) {
  const name = PLANS[order.plan as BuyPlan]?.name ?? order.plan;
  return sendEmail({ kind: "order_paid" }, order.email, `Payment received: ${rm(order.amount_cents)} for BookItLah ${name}`, {
    title: "Payment received. Thank you.",
    bodyHtml: `<p>We have received <strong>${rm(order.amount_cents)}</strong> for the BookItLah ${escapeHtml(name)} package, paid ${order.cycle === "yearly" ? "yearly" : "monthly"}.</p><p>One step is left: create your account and tell us about your business. Your paid period starts on the day you finish, so nothing is lost if you do it later.</p><p>Keep this email. The button below is your way back if you close the page.</p>`,
    ctaLabel: "Finish setting up",
    ctaUrl: `${appUrl()}/buy/success?o=${order.token}`,
  });
}
