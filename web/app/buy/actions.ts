"use server";

import { findUserByEmail, rateLimit } from "@/lib/accounts";
import { q1 } from "@/lib/db";
import { back, str } from "@/lib/form";
import { BUY_PLANS, createOrder } from "@/lib/orders";
import { platformKeys, settlePayment, startOrderPayment } from "@/lib/payments";
import { clientIp, currentUser } from "@/lib/session";
import { myNow } from "@/lib/util";
import { redirect } from "next/navigation";

/** Take the chosen package to the payment page. The account and the business come after the money. */
export async function buyAction(fd: FormData) {
  const plan = str(fd, "plan", 10);
  const cycle = str(fd, "cycle", 10) === "yearly" ? "yearly" : "monthly";
  const here = `/buy?plan=${(BUY_PLANS as readonly string[]).includes(plan) ? plan : "pro"}&cycle=${cycle}`;
  const user = await currentUser();
  if (user && (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id]))) redirect("/portal/billing");
  const email = (user?.email ?? str(fd, "email", 160)).toLowerCase();
  if (!(BUY_PLANS as readonly string[]).includes(plan)) back(here, { err: "Choose a package." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back(here, { err: "Enter a valid email address for your receipt." });
  if (!(await rateLimit(`buy:${await clientIp()}`, 12, 3600))) back(here, { err: "Too many attempts from this connection. Try again later, or WhatsApp us on 012-510 9716." });
  // An owner who already has a business buys from Billing, so one email never pays for two accounts by mistake.
  const known = await findUserByEmail(email);
  if (!user && known && (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [known.id]))) back(here, { err: "That email already has a business on BookItLah. Sign in and pay from Billing." });
  const order = await createOrder({ email, plan, cycle });
  let url: string;
  // Local development has no gateway keys. There, and never in production, the payment is settled on the spot so the
  // pages after payment can be checked.
  if (process.env.NODE_ENV !== "production" && !platformKeys()) {
    const pay = await q1<any>("INSERT INTO payments (plan_order_id, purpose, amount_cents, online, date, provider_ref) VALUES ($1,'order',$2,true,$3,'') RETURNING id", [order.id, order.amount_cents, myNow().date]);
    await q1("UPDATE plan_orders SET payment_id = $2 WHERE id = $1 RETURNING id", [order.id, pay!.id]);
    await settlePayment(pay!.id, "local-test", "duitnow_qr");
    redirect(`/buy/success?o=${order.token}`);
  }
  try {
    url = await startOrderPayment(order);
  } catch {
    back(here, { err: "The payment page could not be opened. Please try again in a minute, or WhatsApp us on 012-510 9716." });
  }
  redirect(url);
}
