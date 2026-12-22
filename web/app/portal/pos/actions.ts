"use server";

import { back, str } from "@/lib/form";
import { emailInvoice } from "@/lib/payments";
import { type CartLine, createOrder, PosError } from "@/lib/pos";
import { atLeast, audit, portalCtx } from "@/lib/session";
import { toCents } from "@/lib/util";

export async function saleAction(fd: FormData) {
  const ctx = await portalCtx();
  let lines: CartLine[] = [];
  try {
    lines = JSON.parse(str(fd, "cart", 20000) || "[]");
  } catch {
    back("/portal/pos", { err: "The cart could not be read. Please try again." });
  }
  const manager = atLeast(ctx, "manager");
  try {
    const { order, invoice, customer } = await createOrder({
      business: ctx.business,
      outlet: ctx.outlet,
      lines,
      method: str(fd, "method"),
      discountCents: manager ? toCents(str(fd, "discount", 12)) : 0,
      memberId: str(fd, "member", 60) || ctx.member?.id || null,
      customer: { name: str(fd, "name", 80), phone: str(fd, "phone", 30), email: str(fd, "email", 160) },
      allowCustom: manager,
      byName: ctx.user.name,
    });
    if (customer?.email) await emailInvoice(invoice.id).catch(() => {});
    await audit(ctx, "pos.sale", `${order.code} total ${order.total_cents}`);
    back(`/portal/pos?receipt=${invoice.id}`, { ok: `Sale ${order.code} recorded: RM${(order.total_cents / 100).toFixed(2)}.` });
  } catch (e) {
    if (e instanceof PosError) back("/portal/pos", { err: e.message });
    throw e;
  }
}
