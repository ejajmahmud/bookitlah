import { autopayOn } from "@/lib/autopay";
import { q, q1 } from "@/lib/db";
import { sendEmail } from "@/lib/notify";
import { GRACE_DAYS, PLANS, planPriceCents } from "@/lib/plans";
import { addDays, appUrl, escapeHtml, myNow, rm } from "@/lib/util";

/** Each notice is sent once: the key is remembered. */
async function once(key: string) {
  return Boolean(await q1<any>("INSERT INTO counters (key, value) VALUES ($1, 1) ON CONFLICT (key) DO NOTHING RETURNING key", [key]));
}

const day = (d: Date | string) => new Date(d).toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" });
const myDate = (d: Date | string) => new Date(new Date(d).getTime() + 8 * 3600_000).toISOString().slice(0, 10);

async function mail(row: any, kind: string, subject: string, title: string, bodyHtml: string, ctaLabel = "Open Billing") {
  if (!row.owner_email) return;
  await sendEmail({ businessId: row.business_id, kind }, row.owner_email, subject, { title, bodyHtml: `<p>Hi ${escapeHtml(row.owner_name || "there")},</p>${bodyHtml}`, ctaLabel, ctaUrl: `${appUrl()}/portal/billing` }).catch(() => {});
}

const what = (inv: any) => (inv.plan === "exit" ? "the early exit fee" : inv.plan_cents > 0 ? `the ${PLANS[inv.plan as keyof typeof PLANS]?.name ?? inv.plan} package, ${inv.period_start} to ${inv.period_end}` : "commission on online bookings");

/**
 * The emails around a renewal, so nobody is paused without warning:
 * 3 days before the paid period ends; when the invoice is ready; 3 days before it is due; on its last day; and when the account pauses.
 */
export async function renewalEmails() {
  const today = myNow().date;

  // 1. The paid period ends within 3 days.
  const soon = await q<any>(
    `SELECT b.*, b.id AS business_id, u.email AS owner_email, u.name AS owner_name FROM businesses b JOIN users u ON u.id = b.owner_user_id
     WHERE b.status = 'active' AND b.plan <> 'launch' AND b.current_period_end > now() AND b.current_period_end <= now() + interval '3 days'`
  );
  for (const b of soon) {
    const end = myDate(b.current_period_end);
    if (!(await once(`renew-soon:${b.id}:${end}`))) continue;
    const next = { ...b, plan: b.pending_plan ?? b.plan, billing_cycle: b.pending_cycle ?? b.billing_cycle };
    const price = rm(planPriceCents(next));
    const name = PLANS[next.plan as keyof typeof PLANS]?.name ?? next.plan;
    if (autopayOn(b)) {
      await mail(b, "renewal_soon", `${b.name} renews on ${day(b.current_period_end)}`, "Your package renews soon", `<p>Your ${escapeHtml(name)} package for ${escapeHtml(b.name)} renews on <strong>${day(b.current_period_end)}</strong>. Auto-renew is on, so <strong>${price}</strong> will be charged to your ${escapeHtml(b.autopay_card || "saved card")} that day, and a receipt will follow.</p><p>To change package, change card or switch auto-renew off, open Billing before then.</p>`);
    } else {
      await mail(b, "renewal_soon", `${b.name} renews on ${day(b.current_period_end)}`, "Your package renews soon", `<p>Your ${escapeHtml(name)} package for ${escapeHtml(b.name)} runs until <strong>${day(b.current_period_end)}</strong>. An invoice for <strong>${price}</strong> will be ready in Billing that day, and you have ${GRACE_DAYS} days to pay it by DuitNow QR, FPX or card.</p><p>Prefer not to think about it? Switch on auto-renew in Billing and each invoice is paid from your card.</p>`);
    }
  }

  // 2 to 4. Invoices waiting to be paid.
  const due = await q<any>(
    `SELECT i.*, b.name AS business_name, b.status AS business_status, u.email AS owner_email, u.name AS owner_name
     FROM sub_invoices i JOIN businesses b ON b.id = i.business_id JOIN users u ON u.id = b.owner_user_id
     WHERE i.status = 'due' AND i.total_cents > 0 AND b.status <> 'unpaid' AND i.due_date >= $1`,
    [addDays(today, -2)]
  );
  for (const inv of due) {
    const total = `<strong>${rm(inv.total_cents)}</strong>`;
    const head = `Invoice ${escapeHtml(inv.number)} for ${escapeHtml(inv.business_name)}`;
    if (inv.business_status === "suspended") {
      if (await once(`inv-paused:${inv.id}`)) await mail(inv, "invoice_paused", `${inv.business_name} is paused: invoice ${inv.number} is unpaid`, "Your account is paused", `<p>${head} was not paid by ${escapeHtml(inv.due_date)}, so the portal and the booking page are paused. Customers cannot book online for now.</p><p>Nothing is lost. Pay ${total} from Billing and everything switches back on straight away.</p>`, "Pay and switch back on");
      continue;
    }
    // Only a fresh invoice gets the "ready" email, so older open invoices do not suddenly produce one.
    if (new Date(inv.created_at).getTime() > Date.now() - 2 * 86_400_000 && (await once(`inv-ready:${inv.id}`))) {
      await mail(inv, "invoice_ready", `Invoice ${inv.number}: ${rm(inv.total_cents)} due by ${inv.due_date}`, "Your invoice is ready", `<p>${head} is ready: ${total} for ${escapeHtml(what(inv))}.</p><p>Please pay it from Billing by <strong>${escapeHtml(inv.due_date)}</strong>, by DuitNow QR, FPX or card. Your account keeps working in the meantime.</p>`, "Pay invoice");
      continue;
    }
    if (inv.due_date === today) {
      if (await once(`inv-last:${inv.id}`)) await mail(inv, "invoice_last_day", `Last day to pay invoice ${inv.number}`, "Last day to pay", `<p>${head} is due <strong>today</strong>: ${total}.</p><p>If it is still unpaid tomorrow, the portal and the booking page pause until it is paid.</p>`, "Pay invoice");
    } else if (inv.due_date > today && inv.due_date <= addDays(today, 3)) {
      if (await once(`inv-remind:${inv.id}`)) await mail(inv, "invoice_reminder", `Reminder: invoice ${inv.number} is due on ${inv.due_date}`, "Your invoice is still unpaid", `<p>${head} is still open: ${total}, due by <strong>${escapeHtml(inv.due_date)}</strong>.</p><p>The account pauses if the invoice is unpaid after that date.</p>`, "Pay invoice");
    }
  }
}
