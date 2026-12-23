import { q, q1, tx, type Queryable } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { nextNumber } from "@/lib/booking";
import { GRACE_DAYS, LAUNCH_COMMISSION_PCT, LAUNCH_INACTIVE_DAYS, LAUNCH_MONTHS, PLANS, TRIAL_DAYS } from "@/lib/plans";
import { addDays, appUrl, escapeHtml, myNow } from "@/lib/util";

// 60 founding places: 15 in each of 4 groups. Round one opens 5 per group; HQ opens the rest.
export const GROUPS = {
  sports: "Sports venues",
  salon: "Salons and spas",
  gaming: "Gaming centres",
  others: "Barbershops and others",
} as const;
export type Group = keyof typeof GROUPS;
export const ROUND_ONE_PER_GROUP = 5;
export const FULL_PER_GROUP = 15;
export const AGREEMENT_VERSION = "2026-12-22.2";

export function groupOf(category: string): Group {
  return category === "sports" || category === "salon" || category === "gaming" ? category : "others";
}

export async function getSetting(key: string, fallback: string) {
  return (await q1<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]))?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  await q("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", [key, value]);
}

export async function launchState(db: Queryable = { query: q }) {
  const rows = await db.query<{ key: string; value: string }>("SELECT key, value FROM settings WHERE key IN ('launch_open','launch_round')");
  const open = (rows.find((r) => r.key === "launch_open")?.value ?? "1") === "1";
  const round = rows.find((r) => r.key === "launch_round")?.value === "2" ? 2 : 1;
  const perGroup = round === 2 ? FULL_PER_GROUP : ROUND_ONE_PER_GROUP;
  const used = await db.query<{ g: string; c: number }>("SELECT launch_group AS g, COUNT(*)::int AS c FROM businesses WHERE plan = 'launch' GROUP BY launch_group");
  const places = Object.fromEntries(
    (Object.keys(GROUPS) as Group[]).map((g) => {
      const taken = used.find((u) => u.g === g)?.c ?? 0;
      return [g, { taken, left: Math.max(0, perGroup - taken), cap: perGroup }];
    })
  ) as Record<Group, { taken: number; left: number; cap: number }>;
  const totalLeft = Object.values(places).reduce((s, p) => s + p.left, 0);
  return { open, round, perGroup, places, totalLeft, totalTaken: Object.values(places).reduce((s, p) => s + p.taken, 0) };
}

export const AGREEMENT_TERMS: [string, string][] = [
  ["Term", `${LAUNCH_MONTHS} months from the sign-up date. This is a fixed one-year agreement.`],
  ["What you get", "The BookItLah Pro package for one outlet, with RM0 subscription for the whole term."],
  ["Commission", `${LAUNCH_COMMISSION_PCT}% of every successful booking paid online, with no cap. Payment gateway fees are separate and are between you and the gateway. Nothing is charged on cash, walk-in or counter sales.`],
  ["Online payment", "Bookings made on your BookItLah booking page are paid in full online. Your booking page opens once your own HitPay account is connected."],
  ["Paying commission", "Commission is added up each month and invoiced at the start of the following month. An invoice unpaid 7 days after its due date pauses the account until it is settled."],
  ["Leaving before the year ends", "If you end this agreement early, you pay an early exit fee equal to the Pro subscription of RM149 for each month, or part of a month, left in the term. Zylax waives this fee where you leave because the BookItLah system was at fault."],
  ["Staying active", `At least one paid online booking every ${LAUNCH_INACTIVE_DAYS} days. If there is none, Zylax may give the free place to another venue and move your account to a standard ${TRIAL_DAYS}-day trial, with no early exit fee.`],
  ["After the year", "Pro at RM149 a month or Starter at RM79 a month, with 2% commission on online bookings capped at RM100 per outlet each month. You may also leave at the end of the term at no cost."],
  ["Notice", "We remind you 60 days and 30 days before the term ends. You choose Pro, Starter or to leave. If you make no choice, the account continues on Pro."],
  ["Moving to a paid package early", "You can switch to a paid package and the 2% rate at any time, with no early exit fee. The switch cannot be reversed."],
  ["Your data", "Your customers, bookings and records remain yours. If you leave, you can export them first."],
];

/** Months, or part months, left in the term. */
export function monthsLeft(launchEndsAt: Date | string, at: Date = new Date()) {
  const days = (new Date(launchEndsAt).getTime() - at.getTime()) / 86_400_000;
  return Math.max(0, Math.min(LAUNCH_MONTHS, Math.ceil(days / 30.4375)));
}

/** Early exit fee: the Pro subscription for each month left in the term. */
export function exitFeeCents(launchEndsAt: Date | string, at: Date = new Date()) {
  return monthsLeft(launchEndsAt, at) * PLANS.pro.monthlyCents;
}

export function agreementText(businessName: string, signer: string, signedOn: string) {
  return [
    "BookItLah Founding Venue Agreement",
    `Version ${AGREEMENT_VERSION}`,
    `Between Zylax Technologies, Kuala Lumpur ("Zylax") and ${businessName} ("the Venue").`,
    "",
    ...AGREEMENT_TERMS.map(([k, v], i) => `${i + 1}. ${k}. ${v}`),
    "",
    "The BookItLah Terms of Service and Privacy Policy also apply. Where they differ from this agreement, this agreement applies during the free period.",
    "",
    `Accepted electronically by ${signer} for ${businessName} on ${signedOn}.`,
  ].join("\n");
}

export class LaunchFull extends Error {}

function endDate() {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + LAUNCH_MONTHS);
  return d;
}

/** Put a business on the launch offer and record the signed agreement. Enforces the places per group unless HQ overrides. */
export async function enrolLaunch(input: { businessId: string; category: string; signerName: string; signerEmail: string; userId: string | null; ip: string; override?: boolean }) {
  return tx(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(771001)").catch(() => {});
    const state = await launchState(db);
    const group = groupOf(input.category);
    if (!input.override && (!state.open || state.places[group].left <= 0)) throw new LaunchFull(group);
    const ends = endDate();
    const b = (
      await db.query<any>(
        `UPDATE businesses SET plan = 'launch', billing_cycle = 'monthly', status = 'active', trial_ends_at = NULL, launch_ends_at = $2, current_period_end = $2,
           launch_group = $3, launch_notice = 0, launch_warned_at = NULL, custom_price_cents = NULL, extra_outlets = 0 WHERE id = $1 RETURNING *`,
        [input.businessId, ends, group]
      )
    )[0];
    const signedOn = new Date().toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" });
    await db.query("INSERT INTO agreements (business_id, user_id, signer_name, signer_email, version, body, ip) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
      b.id, input.userId, input.signerName, input.signerEmail, AGREEMENT_VERSION, agreementText(b.name, input.signerName, signedOn), input.ip,
    ]);
    await db.query("UPDATE sub_invoices SET status = 'void' WHERE business_id = $1 AND status = 'due' AND commission_cents = 0", [b.id]);
    return b;
  });
}

async function ownerEmail(business: any) {
  return (await q1<{ email: string }>("SELECT email FROM users WHERE id = $1", [business.owner_user_id]))?.email ?? "";
}

async function mail(business: any, kind: string, subject: string, bodyHtml: string, ctaLabel = "Open billing", path = "/portal/billing") {
  const to = await ownerEmail(business);
  if (to) await sendEmail({ businessId: business.id, kind }, to, subject, { title: subject, bodyHtml, ctaLabel, ctaUrl: `${appUrl()}${path}` });
}

export async function sendAgreementCopy(business: any) {
  const a = await q1<any>("SELECT * FROM agreements WHERE business_id = $1 ORDER BY signed_at DESC LIMIT 1", [business.id]);
  if (!a) return;
  await mail(business, "agreement", "Your BookItLah Founding Venue Agreement", `<p>Thank you for joining as a founding venue. This is your copy of the agreement.</p><p style="white-space:pre-wrap;font-size:13px;">${escapeHtml(a.body)}</p>`, "View agreement", "/portal/billing/agreement");
}

/** Days since the venue's last paid online booking, counted from the day it joined if there has been none. */
const IDLE_SQL = `EXTRACT(DAY FROM now() - COALESCE(
    (SELECT MAX(p.paid_at) FROM payments p WHERE p.business_id = b.id AND p.online AND p.status = 'paid' AND p.purpose = 'booking'),
    b.launch_ends_at - interval '${LAUNCH_MONTHS} months'))::int`;

/** For one founding venue: days left in the free year, and days since its last paid online booking. */
export async function launchStatus(businessId: string) {
  return q1<{ days_left: number; idle_days: number; had_booking: boolean }>(
    `SELECT GREATEST(0, CEIL(EXTRACT(EPOCH FROM b.launch_ends_at - now()) / 86400))::int AS days_left, ${IDLE_SQL} AS idle_days,
            EXISTS (SELECT 1 FROM payments p WHERE p.business_id = b.id AND p.online AND p.status = 'paid' AND p.purpose = 'booking') AS had_booking
     FROM businesses b WHERE b.id = $1 AND b.plan = 'launch'`,
    [businessId]
  );
}

export async function launchVenues() {
  return q<any>(
    `SELECT b.*, u.email AS owner_email, ${IDLE_SQL} AS idle_days,
            (SELECT COALESCE(SUM(fee_cents),0)::int FROM commissions c WHERE c.business_id = b.id) AS commission_total,
            (SELECT bool_or(gateway_active) FROM outlets o WHERE o.business_id = b.id) AS gateway
     FROM businesses b JOIN users u ON u.id = b.owner_user_id WHERE b.plan = 'launch' ORDER BY idle_days DESC`
  );
}

/** Move a venue off the launch offer onto a paid package. Billing starts now. */
export async function leaveLaunch(businessId: string, plan: "starter" | "pro", mode: "now" | "trial") {
  await q(
    `UPDATE businesses SET plan = $2, status = 'trial', trial_ends_at = CASE WHEN $3 = 'trial' THEN now() + interval '${TRIAL_DAYS} days' ELSE now() END,
       current_period_end = NULL, launch_group = NULL WHERE id = $1 AND plan = 'launch'`,
    [businessId, plan, mode]
  );
}

/** Daily: reminders 60 and 30 days before the free year ends, the switch at the end, and a warning to venues that have gone quiet. */
export async function runLaunchLifecycle() {
  const venues = await q<any>(`SELECT b.*, ${IDLE_SQL} AS idle_days FROM businesses b WHERE b.plan = 'launch'`);
  for (const b of venues) {
    const daysLeft = Math.ceil((new Date(b.launch_ends_at).getTime() - Date.now()) / 86_400_000);
    if (daysLeft <= 0) {
      const next = b.next_plan === "starter" ? "starter" : "pro";
      await leaveLaunch(b.id, next, "now");
      await mail(b, "launch_ended", "Your free year with BookItLah has ended", `<p>Thank you for being a founding venue. Your account has moved to the ${next === "pro" ? "Pro package at RM149" : "Starter package at RM79"} a month, with 2% commission on online bookings capped at RM100 per outlet.</p><p>Your first invoice is ready in Billing. You can change package or cancel there.</p>`);
      continue;
    }
    const stage = daysLeft <= 30 ? 2 : daysLeft <= 60 ? 1 : 0;
    if (stage > b.launch_notice) {
      await q("UPDATE businesses SET launch_notice = $2 WHERE id = $1", [b.id, stage]);
      await mail(b, "launch_notice", `Your free year ends in ${daysLeft} days`, `<p>Your founding venue year with BookItLah ends on ${new Date(b.launch_ends_at).toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" })}.</p><p>From then you choose Pro at RM149 a month or Starter at RM79 a month, with commission dropping from 5% to 2%, capped at RM100 per outlet. If you make no choice, the account continues on Pro. You can also leave at the end of the term at no cost.</p>`, "Choose your package");
    }
    const warnedRecently = b.launch_warned_at && Date.now() - new Date(b.launch_warned_at).getTime() < 30 * 86_400_000;
    if (b.idle_days >= LAUNCH_INACTIVE_DAYS - 15 && !warnedRecently) {
      await q("UPDATE businesses SET launch_warned_at = now() WHERE id = $1", [b.id]);
      await mail(b, "launch_inactive", "Keep your free BookItLah place", `<p>Your booking page has had no paid online booking for ${b.idle_days} days. Founding venue places stay with venues that take at least one paid online booking every ${LAUNCH_INACTIVE_DAYS} days.</p><p>Share your booking link with your customers, or reply to this email if something is stopping you and we will help.</p>`, "Open your portal", "/portal");
    }
  }
  return venues.length;
}

/**
 * A founding venue ends the agreement early. The account closes, its place is freed, and an early exit
 * invoice is raised for the months left plus any commission not yet billed. HQ can waive the fee.
 */
export async function exitLaunchEarly(businessId: string) {
  const today = myNow().date;
  return tx(async (db) => {
    const b = (await db.query<any>("SELECT * FROM businesses WHERE id = $1 AND plan = 'launch' FOR UPDATE", [businessId]))[0];
    if (!b) return null;
    const fee = exitFeeCents(b.launch_ends_at);
    await db.query("UPDATE sub_invoices SET status = 'void' WHERE business_id = $1 AND status = 'due'", [b.id]);
    await db.query("UPDATE commissions SET sub_invoice_id = NULL WHERE business_id = $1 AND sub_invoice_id IN (SELECT id FROM sub_invoices WHERE business_id = $1 AND status = 'void')", [b.id]);
    const seq = await nextNumber(db, "subinv");
    const inv = (
      await db.query<any>(
        "INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, due_date) VALUES ($1,$2,$3,$3,'exit',$4,$5) RETURNING *",
        [`BKL-${today.slice(0, 7).replace("-", "")}-${String(seq).padStart(5, "0")}`, b.id, today, fee, addDays(today, GRACE_DAYS)]
      )
    )[0];
    const com = (await db.query<{ s: number }>("WITH u AS (UPDATE commissions SET sub_invoice_id = $2 WHERE business_id = $1 AND sub_invoice_id IS NULL RETURNING fee_cents) SELECT COALESCE(SUM(fee_cents),0)::int AS s FROM u", [b.id, inv.id]))[0].s;
    const invoice = (await db.query<any>("UPDATE sub_invoices SET commission_cents = $2, total_cents = plan_cents + $2 WHERE id = $1 RETURNING *", [inv.id, com]))[0];
    await db.query("UPDATE businesses SET plan = 'pro', status = 'cancelled', launch_group = NULL, current_period_end = NULL WHERE id = $1", [b.id]);
    return { invoice, months: monthsLeft(b.launch_ends_at), fee };
  });
}

/** Months a founding venue must stay on a paid package if it leaves the free year early. 0 means no minimum. */
export async function minPaidMonths() {
  const n = Math.floor(Number(await getSetting("launch_min_paid_months", "0")));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 24) : 0;
}

/** Called when a founding venue moves to a paid package before its free year ends. */
export async function startMinTerm(businessId: string) {
  const months = await minPaidMonths();
  if (months > 0) await q("UPDATE businesses SET min_term_until = now() + ($2 || ' months')::interval WHERE id = $1", [businessId, String(months)]);
  return months;
}

/** Months still owed on the minimum paid period, counting part months. */
export function minTermMonthsLeft(until: Date | string | null, at: Date = new Date()) {
  if (!until) return 0;
  const days = (new Date(until).getTime() - at.getTime()) / 86_400_000;
  return days <= 0 ? 0 : Math.ceil(days / 30.4375);
}

/**
 * A venue that left the free year for a paid package cancels inside its minimum period:
 * it is invoiced the package price for each month left. Call after the subscription is cancelled.
 */
export async function exitMinTermEarly(businessId: string) {
  const today = myNow().date;
  return tx(async (db) => {
    const b = (await db.query<any>("SELECT * FROM businesses WHERE id = $1 FOR UPDATE", [businessId]))[0];
    const months = b ? minTermMonthsLeft(b.min_term_until) : 0;
    if (!b || months === 0 || (b.plan !== "starter" && b.plan !== "pro")) return null;
    const fee = months * PLANS[b.plan as "starter" | "pro"].monthlyCents;
    const seq = await nextNumber(db, "subinv");
    const invoice = (
      await db.query<any>(
        "INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, total_cents, due_date) VALUES ($1,$2,$3,$3,'exit',$4,$4,$5) RETURNING *",
        [`BKL-${today.slice(0, 7).replace("-", "")}-${String(seq).padStart(5, "0")}`, b.id, today, fee, addDays(today, GRACE_DAYS)]
      )
    )[0];
    await db.query("UPDATE businesses SET min_term_until = NULL WHERE id = $1", [b.id]);
    return { invoice, months, fee };
  });
}

/** HQ waives the early exit fee, for example where the system was at fault. Commission already earned stays payable. */
export async function waiveExitFee(invoiceId: string) {
  const inv = await q1<any>("UPDATE sub_invoices SET plan_cents = 0, total_cents = commission_cents WHERE id = $1 AND plan = 'exit' AND status = 'due' RETURNING *", [invoiceId]);
  if (inv && inv.total_cents === 0) await q("UPDATE sub_invoices SET status = 'void' WHERE id = $1", [inv.id]);
  return inv;
}
