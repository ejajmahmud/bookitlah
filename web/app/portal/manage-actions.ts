"use server";

import { claimUnverified, createUser, findUserByEmail, issueToken } from "@/lib/accounts";
import { GRID } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { back, bool, int, str } from "@/lib/form";
import { sendEmail } from "@/lib/notify";
import { emailInvoice } from "@/lib/payments";
import { staffLimit } from "@/lib/plans";
import { staffEarnings } from "@/lib/reports";
import { atLeast, audit, portalCtx } from "@/lib/session";
import { appUrl, escapeHtml, myNow, normPhone, parseHhmm, toCents } from "@/lib/util";

// ---------- customers ----------
export async function saveCustomerAction(fd: FormData) {
  const ctx = await portalCtx();
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 80);
  if (name.length < 2) back("/portal/customers", { err: "Enter a name." });
  const vals = [name, normPhone(str(fd, "phone", 30)), str(fd, "email", 160).toLowerCase(), str(fd, "notes", 500), bool(fd, "marketing_ok")];
  if (id) await q("UPDATE customers SET name=$1, phone=$2, email=$3, notes=$4, marketing_ok=$5 WHERE id=$6 AND business_id=$7", [...vals, id, ctx.business.id]);
  else await q("INSERT INTO customers (name, phone, email, notes, marketing_ok, business_id) VALUES ($1,$2,$3,$4,$5,$6)", [...vals, ctx.business.id]);
  back("/portal/customers", { ok: "Customer saved." });
}

// ---------- inventory ----------
export async function saveProductAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 80);
  if (name.length < 2) back("/portal/inventory", { err: "Enter a product name." });
  const vals = [name, str(fd, "sku", 40), toCents(str(fd, "price")), toCents(str(fd, "cost")), Math.max(0, int(fd, "low", 5))];
  if (id) {
    await q("UPDATE products SET name=$1, sku=$2, price_cents=$3, cost_cents=$4, low_stock_at=$5 WHERE id=$6 AND outlet_id=$7", [...vals, id, ctx.outlet.id]);
  } else {
    const stock = Math.max(0, int(fd, "stock", 0));
    const p = await q1<any>("INSERT INTO products (name, sku, price_cents, cost_cents, low_stock_at, stock, outlet_id) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [...vals, stock, ctx.outlet.id]);
    if (stock) await q("INSERT INTO stock_moves (product_id, delta, reason, by_name) VALUES ($1,$2,'Opening stock',$3)", [p.id, stock, ctx.user.name]);
  }
  back("/portal/inventory", { ok: "Product saved." });
}

export async function adjustStockAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const delta = int(fd, "delta", 0);
  if (!delta) back("/portal/inventory", { err: "Enter how many units to add or remove." });
  const p = await q1<any>("UPDATE products SET stock = GREATEST(0, stock + $3) WHERE id = $1 AND outlet_id = $2 RETURNING id, name, stock", [str(fd, "id", 60), ctx.outlet.id, delta]);
  if (!p) back("/portal/inventory", { err: "Product not found." });
  await q("INSERT INTO stock_moves (product_id, delta, reason, by_name) VALUES ($1,$2,$3,$4)", [p.id, delta, str(fd, "reason", 80) || (delta > 0 ? "Restock" : "Adjustment"), ctx.user.name]);
  back("/portal/inventory", { ok: `${p.name}: ${p.stock} in stock.` });
}

export async function archiveAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const table = str(fd, "table");
  const path = str(fd, "back", 100) || "/portal";
  if (!["products", "services", "resources", "addons", "passes", "price_rules"].includes(table)) back(path, { err: "Unknown item." });
  if (table === "price_rules") await q("DELETE FROM price_rules WHERE id = $1 AND outlet_id = $2", [str(fd, "id", 60), ctx.outlet.id]);
  else await q(`UPDATE ${table} SET active = false WHERE id = $1 AND outlet_id = $2`, [str(fd, "id", 60), ctx.outlet.id]);
  back(path, { ok: "Removed." });
}

// ---------- services, resources, add-ons, hours ----------
export async function saveServiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const here = "/portal/services";
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 80);
  const dur = int(fd, "duration", 60);
  if (name.length < 2) back(here, { err: "Enter a service name." });
  if (dur < GRID || dur > 600 || dur % GRID) back(here, { err: "Duration must be a multiple of 15 minutes, up to 10 hours." });
  const perPerson = str(fd, "per_person") === "on";
  const minPax = perPerson ? Math.min(100, Math.max(1, int(fd, "min_pax", 1))) : 1;
  const maxPax = perPerson ? Math.min(100, Math.max(minPax, int(fd, "max_pax", minPax))) : 1;
  const weekendRaw = str(fd, "weekend_price", 12);
  const vals = [name, dur, toCents(str(fd, "price")), str(fd, "kind", 20), int(fd, "sort", 0), perPerson, minPax, maxPax, weekendRaw ? toCents(weekendRaw) : null, str(fd, "description", 200)];
  if (id) await q("UPDATE services SET name=$1, duration_min=$2, price_cents=$3, resource_kind=$4, sort=$5, per_person=$6, min_pax=$7, max_pax=$8, weekend_price_cents=$9, description=$10 WHERE id=$11 AND outlet_id=$12", [...vals, id, ctx.outlet.id]);
  else await q("INSERT INTO services (name, duration_min, price_cents, resource_kind, sort, per_person, min_pax, max_pax, weekend_price_cents, description, outlet_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [...vals, ctx.outlet.id]);
  back(here, { ok: "Service saved." });
}

export async function saveResourceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 60);
  if (!name) back("/portal/services", { err: "Enter a name." });
  const vals = [name, str(fd, "kind", 20) || "court", int(fd, "sort", 0), str(fd, "online") !== "0"];
  if (id) await q("UPDATE resources SET name=$1, kind=$2, sort=$3, online=$4 WHERE id=$5 AND outlet_id=$6", [...vals, id, ctx.outlet.id]);
  else await q("INSERT INTO resources (name, kind, sort, online, outlet_id) VALUES ($1,$2,$3,$4,$5)", [...vals, ctx.outlet.id]);
  await audit(ctx, "resource.saved", `${name}: ${vals[3] ? "bookable online" : "walk-in only"}`);
  back("/portal/services", { ok: vals[3] ? "Saved." : `Saved. ${name} is walk-in only and is hidden from online booking.` });
}

/** Hours kept for walk-ins: customers cannot book them online, staff still can at the counter. */
export async function saveWalkinWindowAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const from = parseHhmm(str(fd, "from", 5));
  const to = parseHhmm(str(fd, "to", 5));
  if (from == null || to == null || to <= from) back("/portal/services", { err: "Enter a start time and a later end time." });
  const days = fd.getAll("day").map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!days.length) back("/portal/services", { err: "Tick at least one day." });
  const rid = str(fd, "resource", 60);
  const resource = rid ? await q1<any>("SELECT id, name FROM resources WHERE id = $1 AND outlet_id = $2 AND active", [rid, ctx.outlet.id]) : null;
  if (rid && !resource) back("/portal/services", { err: "Choose a court from this outlet." });
  await q("INSERT INTO walkin_windows (outlet_id, resource_id, days, start_min, end_min) VALUES ($1,$2,$3,$4,$5)", [ctx.outlet.id, resource?.id ?? null, JSON.stringify(days), from, to]);
  await audit(ctx, "walkin_window.added", `${resource?.name ?? "All"} ${str(fd, "from", 5)} to ${str(fd, "to", 5)}`);
  back("/portal/services", { ok: "Saved. Those hours are hidden from online booking. Bookings already made online are kept." });
}

export async function removeWalkinWindowAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  await q("DELETE FROM walkin_windows WHERE id = $1 AND outlet_id = $2", [str(fd, "id", 60), ctx.outlet.id]);
  await audit(ctx, "walkin_window.removed", "");
  back("/portal/services", { ok: "Removed. Those hours can be booked online again." });
}

export async function saveAddonAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const name = str(fd, "name", 60);
  if (!name) back("/portal/services", { err: "Enter an add-on name." });
  await q("INSERT INTO addons (name, price_cents, outlet_id) VALUES ($1,$2,$3)", [name, toCents(str(fd, "price")), ctx.outlet.id]);
  back("/portal/services", { ok: "Add-on saved." });
}

export async function saveHoursAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const hours: Record<string, [number, number][]> = {};
  for (let d = 0; d < 7; d++) {
    if (!bool(fd, `open_${d}`)) { hours[String(d)] = []; continue; }
    const a = parseHhmm(str(fd, `from_${d}`));
    const z = parseHhmm(str(fd, `to_${d}`));
    if (a == null || z == null || z <= a || a % GRID || z % GRID) back("/portal/services", { err: "Opening and closing times must be on 15 minute marks, with closing after opening." });
    hours[String(d)] = [[a, z]];
  }
  const slot = int(fd, "slot", 60);
  if (![15, 30, 45, 60, 90, 120].includes(slot)) back("/portal/services", { err: "Choose a slot length from the list." });
  await q("UPDATE outlets SET open_hours = $2, slot_minutes = $3 WHERE id = $1", [ctx.outlet.id, JSON.stringify(hours), slot]);
  await audit(ctx, "outlet.hours");
  back("/portal/services", { ok: "Opening hours saved." });
}

// ---------- staff ----------
/** Give a team member a login: link (or create) the account for that email and email them how to get in. */
async function inviteMember(ctx: Awaited<ReturnType<typeof portalCtx>>, name: string, email: string, role: string) {
  const existing = await findUserByEmail(email);
  // An account nobody proved they own may have been set up by someone else: wipe its password before linking.
  if (existing && !existing.email_verified_at) await claimUnverified(existing.id);
  const user = existing ?? (await createUser({ name, email }));
  const who = escapeHtml(ctx.user.name || "Your manager");
  const where = escapeHtml(ctx.business.name);
  const needsPassword = !existing || !existing.password_hash || !existing.email_verified_at;
  let sent: boolean;
  if (needsPassword) {
    const token = await issueToken(user.id, "reset", 60 * 24 * 7);
    sent = await sendEmail({ businessId: ctx.business.id, kind: "invite" }, email, `You have been added to ${ctx.business.name} on BookItLah`, {
      title: `Join ${where}`,
      bodyHtml: `<p>${who} added you as ${role} at <strong>${where}</strong>.</p><p>Set your password to sign in. The link works for 7 days.</p>`,
      ctaLabel: "Set password and sign in",
      ctaUrl: `${appUrl()}/auth/create-password?token=${token}`,
    });
  } else {
    // They already have a working login: tell them, and leave their password and any reset link alone.
    sent = await sendEmail({ businessId: ctx.business.id, kind: "invite" }, email, `You have been added to ${ctx.business.name} on BookItLah`, {
      title: `You have joined ${where}`,
      bodyHtml: `<p>${who} added you as ${role} at <strong>${where}</strong>.</p><p>Sign in with your usual BookItLah email and password.</p>`,
      ctaLabel: "Sign in",
      ctaUrl: `${appUrl()}/auth/login`,
    });
  }
  return { userId: user.id, sent };
}

export async function saveMemberAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const here = "/portal/staff";
  const owner = atLeast(ctx, "owner");
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 80);
  const email = str(fd, "email", 160).toLowerCase();
  let role = str(fd, "role");
  if (!["staff", "manager"].includes(role)) role = "staff";
  if (role !== "staff" && !owner) back(here, { err: "Only the owner can create managers." });
  if (name.length < 2) back(here, { err: "Enter the staff member's name." });
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) back(here, { err: "Enter one valid email address." });
  // A manager tied to one outlet can only place people in that outlet.
  const ownOutlet = !owner && ctx.member?.outlet_id ? ctx.member.outlet_id : null;
  const outletId = ownOutlet ?? ctx.outlets.find((o) => o.id === str(fd, "outlet", 60))?.id ?? null;
  const pct = Math.max(0, Math.min(100, int(fd, "commission", 0)));
  const salary = toCents(str(fd, "salary"));

  if (id) {
    const existing = await q1<any>("SELECT * FROM members WHERE id = $1 AND business_id = $2 AND active", [id, ctx.business.id]);
    if (!existing) back(here, { err: "Staff member not found." });
    if (!owner) {
      // Managers look after staff, not themselves, other managers or the owner, and not staff of another outlet.
      if (existing.role !== "staff" || existing.id === ctx.member?.id) back(here, { err: "Only the owner can change this person." });
      if (ownOutlet && existing.outlet_id !== ownOutlet) back(here, { err: "That staff member belongs to another outlet." });
    }
    // Only the owner changes roles and pay. Everyone else's edit keeps what is already there.
    const nextRole = existing.role === "owner" ? "owner" : owner ? role : existing.role;
    const nextPct = owner ? pct : existing.commission_pct;
    const nextSalary = owner ? salary : existing.base_salary_cents;
    const nextOutlet = existing.role === "owner" ? null : owner ? outletId : existing.outlet_id;
    let note = "";
    let userId = existing.user_id;
    let nextEmail = existing.email;
    if (!existing.user_id && email) {
      if (await q1("SELECT 1 FROM members WHERE business_id = $1 AND email = $2 AND active AND id <> $3", [ctx.business.id, email, id])) back(here, { err: "Someone with that email is already on your team." });
      const inv = await inviteMember(ctx, name, email, nextRole);
      userId = inv.userId;
      nextEmail = email;
      note = inv.sent ? ` An invitation was emailed to ${email}.` : " The invitation email could not be sent; ask them to use Forgot password on the sign-in page.";
    }
    await q("UPDATE members SET name=$1, phone=$2, role=$3, outlet_id=$4, commission_pct=$5, base_salary_cents=$6, user_id=$7, email=$8 WHERE id=$9", [name, str(fd, "phone", 30), nextRole, nextOutlet, nextPct, nextSalary, userId, nextEmail, id]);
    await audit(ctx, "staff.updated", `${name}${owner ? ` as ${nextRole}` : ""}`);
    back(here, { ok: `Staff member saved.${note}` });
  }

  const limit = staffLimit(ctx.business);
  const count = (await q1<any>("SELECT COUNT(*)::int AS c FROM members WHERE business_id = $1 AND active AND role <> 'owner'", [ctx.business.id]))!.c;
  if (limit != null && count >= limit) back(here, { err: `The Starter package includes up to ${limit} staff accounts. Upgrade to Pro for unlimited staff.` });

  let userId: string | null = null;
  let invited = false;
  if (email) {
    if (await q1("SELECT 1 FROM members WHERE business_id = $1 AND email = $2 AND active", [ctx.business.id, email])) back(here, { err: "Someone with that email is already on your team." });
    const inv = await inviteMember(ctx, name, email, role);
    userId = inv.userId;
    invited = inv.sent;
  }
  await q("INSERT INTO members (business_id, user_id, outlet_id, name, email, phone, role, commission_pct, base_salary_cents) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [ctx.business.id, userId, outletId, name, email, str(fd, "phone", 30), role, owner ? pct : 0, owner ? salary : 0]);
  await audit(ctx, "staff.added", `${name} as ${role}`);
  back(here, { ok: email ? (invited ? `${name} added. An invitation was emailed to ${email}.` : `${name} added, but the invitation email could not be sent. Ask them to use Forgot password on the sign-in page.`) : `${name} added without a login. Edit them and add an email to give them access.` });
}

export async function removeMemberAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const m = await q1<any>("UPDATE members SET active = false WHERE id = $1 AND business_id = $2 AND role <> 'owner' RETURNING name", [str(fd, "id", 60), ctx.business.id]);
  if (m) await audit(ctx, "staff.removed", m.name);
  back("/portal/staff", m ? { ok: `${m.name} no longer has access.` } : { err: "The owner cannot be removed." });
}

export async function closePayrollAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner", feature: "staff_commissions" });
  const month = str(fd, "month", 7);
  if (!/^\d{4}-\d{2}$/.test(month) || month >= myNow().month) back("/portal/commissions", { err: "Payroll can be closed for a month that has ended." });
  const lines = await staffEarnings(ctx.business.id, month);
  const total = lines.reduce((s, l) => s + l.total_cents, 0);
  await q("INSERT INTO payroll_runs (business_id, month, lines, total_cents) VALUES ($1,$2,$3,$4) ON CONFLICT (business_id, month) DO UPDATE SET lines = $3, total_cents = $4", [ctx.business.id, month, JSON.stringify(lines), total]);
  await audit(ctx, "payroll.closed", month);
  back(`/portal/commissions?month=${month}`, { ok: `Payroll for ${month} is closed and saved.` });
}

// ---------- invoices ----------
export async function resendInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const inv = await q1<any>("SELECT id, email FROM invoices WHERE id = $1 AND business_id = $2", [str(fd, "id", 60), ctx.business.id]);
  if (!inv) back("/portal/invoices", { err: "Invoice not found." });
  const email = str(fd, "email", 160).toLowerCase();
  if (email && email !== inv.email) await q("UPDATE invoices SET email = $2 WHERE id = $1", [inv.id, email]);
  if (!email && !inv.email) back("/portal/invoices", { err: "Enter an email address to send the invoice to." });
  const ok = await emailInvoice(inv.id);
  back("/portal/invoices", ok ? { ok: "Invoice emailed." } : { err: "The email could not be sent. Check the address and try again." });
}

