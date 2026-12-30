import { q, q1 } from "@/lib/db";
import { plainBrief } from "@/lib/ai";
import { runBilling } from "@/lib/billing";
import { renewalEmails } from "@/lib/renewals";
import { releaseExpiredHolds } from "@/lib/booking";
import { deliverWebhooks } from "@/lib/events";
import { askForReview, notifyOwner, sendCampaign, sendReminder } from "@/lib/messages";
import { runLaunchLifecycle } from "@/lib/launch";
import { hasFeature, isOperational } from "@/lib/plans";
import { snapshot } from "@/lib/reports";
import { addDays, instantOf, myNow } from "@/lib/util";

async function once(key: string) {
  const row = await q1<any>("INSERT INTO counters (key, value) VALUES ($1, 1) ON CONFLICT (key) DO NOTHING RETURNING key", [key]);
  return Boolean(row);
}

async function reminders() {
  const now = myNow();
  const rows = await q<any>(
    `SELECT id, date, start_min, created_at FROM bookings WHERE status = 'confirmed' AND reminder_sent_at IS NULL AND date IN ($1, $2)`,
    [now.date, addDays(now.date, 1)]
  );
  for (const b of rows) {
    const msLeft = instantOf(b.date, b.start_min).getTime() - Date.now();
    // Remind 3 hours ahead, but not for bookings made at the last minute.
    if (msLeft > 0 && msLeft <= 3 * 3600_000 && Date.now() - new Date(b.created_at).getTime() > 3600_000) await sendReminder(b.id).catch(() => {});
  }
}

async function closeOutDay() {
  const now = myNow();
  await q("UPDATE bookings SET status = 'completed' WHERE status = 'checked_in' AND (date < $1 OR (date = $1 AND end_min <= $2))", [now.date, now.minutes]);
  // A booking the venue never scanned is taken as a visit that happened. Staff mark a no-show themselves on the day.
  await q("UPDATE bookings SET status = 'completed' WHERE status = 'confirmed' AND date < $1", [now.date]);
  const done = await q<any>(
    `SELECT b.id FROM bookings b JOIN businesses z ON z.id = b.business_id
     WHERE b.status = 'completed' AND b.review_asked_at IS NULL AND b.date >= $1 AND z.plan IN ('pro','multi','launch') LIMIT 50`,
    [addDays(now.date, -1)]
  );
  for (const b of done) await askForReview(b.id).catch(() => {});
}

/** Once a day at 11am: nudge customers who have not been back for 21 days. Pro and above. */
async function winBack() {
  const now = myNow();
  if (now.minutes < 660 || !(await once(`winback:${now.date}`))) return;
  const businesses = await q<any>("SELECT * FROM businesses WHERE plan IN ('pro','multi','launch')");
  for (const b of businesses) {
    if (!isOperational(b) || !hasFeature(b, "growth")) continue;
    const outlet = await q1<any>("SELECT * FROM outlets WHERE business_id = $1 AND published ORDER BY created_at LIMIT 1", [b.id]);
    if (!outlet) continue;
    const lapsed = await q<any>(
      `SELECT * FROM customers WHERE business_id = $1 AND marketing_ok AND last_visit_at < now() - interval '21 days'
         AND (last_nudge_at IS NULL OR last_nudge_at < now() - interval '30 days') ORDER BY last_visit_at DESC LIMIT 20`,
      [b.id]
    );
    for (const c of lapsed) await sendCampaign(outlet, b, c, "winback", `Hi ${c.name.split(" ")[0]}, it has been a while. Your usual slot at ${outlet.name} is open this week.`).catch(() => {});
  }
}

/** Once a day at 9am: yesterday's overview for each owner. */
async function morningBrief() {
  const now = myNow();
  if (now.minutes < 540 || !(await once(`brief:${now.date}`))) return;
  const businesses = await q<any>("SELECT * FROM businesses WHERE plan IN ('pro','multi','launch')");
  for (const b of businesses) {
    if (!isOperational(b)) continue;
    const outlets = await q<any>("SELECT * FROM outlets WHERE business_id = $1", [b.id]);
    if (!outlets.length) continue;
    await notifyOwner(b, plainBrief(await snapshot(b, outlets)), "Your BookItLah morning brief").catch(() => {});
  }
}

/** Once a day at 10am: remind customers about invoices past their due date, at most once a week per invoice. */
async function overdueReminders() {
  const now = myNow();
  if (now.minutes < 600 || !(await once(`overdue:${now.date}`))) return;
  const { overdueInvoices, emailInvoiceDocument } = await import("@/lib/invoicing");
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  for (const inv of await overdueInvoices(200)) {
    if (await once(`overdue:${inv.id}:${week}`)) await emailInvoiceDocument(inv.id).catch(() => {});
  }
}

type G = { __bklJobs?: boolean; __bklRunning?: boolean };
const g = globalThis as unknown as G;

export async function runJobs() {
  if (g.__bklRunning) return;
  g.__bklRunning = true;
  try {
    const steps: [string, () => Promise<unknown>][] = [
      ["holds", () => releaseExpiredHolds()],
      ["reminders", reminders],
      ["closeout", closeOutDay],
      ["launch", async () => { if (await once(`launch:${myNow().date}`)) await runLaunchLifecycle(); }],
      ["billing", runBilling],
      ["renewals", renewalEmails],
      ["webhooks", () => deliverWebhooks()],
      ["winback", winBack],
      ["brief", morningBrief],
      ["overdue", overdueReminders],
      ["cleanup", async () => {
        await q("DELETE FROM rate_hits WHERE at < now() - interval '1 day'");
        await q("DELETE FROM error_log WHERE created_at < now() - interval '30 days'");
        await q("DELETE FROM auth_tokens WHERE expires_at < now()");
        await q("DELETE FROM notifications WHERE (read_at IS NOT NULL AND created_at < now() - interval '60 days') OR created_at < now() - interval '180 days'");
      }],
    ];
    for (const [name, fn] of steps) {
      try {
        await fn();
      } catch (err) {
        console.error(`[jobs] ${name} failed:`, (err as Error).message);
      }
    }
  } finally {
    g.__bklRunning = false;
  }
}

export function startJobs() {
  if (g.__bklJobs) return;
  g.__bklJobs = true;
  setTimeout(() => void runJobs(), 15_000);
  setInterval(() => void runJobs(), 60_000);
}
