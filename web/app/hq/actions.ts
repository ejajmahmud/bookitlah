"use server";

import { changePlan, raiseInvoice } from "@/lib/billing";
import { q, q1 } from "@/lib/db";
import { back, int, str } from "@/lib/form";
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
    if (!["starter", "pro", "multi"].includes(plan)) back(here, { err: "Choose a package." });
    await changePlan(id, plan, str(fd, "cycle") === "yearly" ? "yearly" : "monthly");
    const custom = str(fd, "custom", 12);
    await q("UPDATE businesses SET extra_outlets = $2, custom_price_cents = $3 WHERE id = $1", [id, Math.max(0, int(fd, "extra", 0)), custom ? toCents(custom) : null]);
    await audit({ user }, "hq.plan", `${plan}, extra outlets ${int(fd, "extra", 0)}, custom price ${custom || "none"}`, id);
    back(here, { ok: "Package updated." });
  }
  if (op === "extend") {
    const days = Math.max(1, Math.min(90, int(fd, "days", 14)));
    await q("UPDATE businesses SET status = 'trial', trial_ends_at = GREATEST(COALESCE(trial_ends_at, now()), now()) + ($2 || ' days')::interval WHERE id = $1", [id, String(days)]);
    await q("UPDATE sub_invoices SET status = 'void' WHERE business_id = $1 AND status = 'due'", [id]);
    await audit({ user }, "hq.trial_extended", `${days} days`, id);
    back(here, { ok: `Trial extended by ${days} days.` });
  }
  if (op === "suspend" || op === "activate") {
    await q("UPDATE businesses SET status = $2, current_period_end = CASE WHEN $2 = 'active' THEN GREATEST(COALESCE(current_period_end, now()), now() + interval '30 days') ELSE current_period_end END WHERE id = $1", [id, op === "suspend" ? "suspended" : "active"]);
    await audit({ user }, `hq.${op}`, "", id);
    back(here, { ok: op === "suspend" ? "Account suspended." : "Account activated for 30 days." });
  }
  if (op === "invoice") {
    const inv = await raiseInvoice(b);
    await audit({ user }, "hq.invoice_raised", inv.number, id);
    back(here, { ok: `Invoice ${inv.number} is open for ${b.name}.` });
  }
  if (op === "mark_paid") {
    const inv = await q1<any>("UPDATE sub_invoices SET status = 'paid', paid_at = now() WHERE id = $1 AND business_id = $2 AND status = 'due' RETURNING *", [str(fd, "invoice", 60), id]);
    if (!inv) back(here, { err: "No open invoice with that id." });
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
