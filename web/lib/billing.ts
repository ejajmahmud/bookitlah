import { q, q1, tx } from "@/lib/db";
import { nextNumber } from "@/lib/booking";
import { GRACE_DAYS, planPriceCents, TRIAL_DAYS, type PlanId } from "@/lib/plans";
import { addDays, myNow } from "@/lib/util";

/** One month or one year after a date. The day is clamped, so 31 January plus a month is 28 February, not 3 March. */
export function periodEnd(start: string, cycle: string) {
  const [y, m, d] = start.split("-").map(Number);
  const ty = cycle === "yearly" ? y + 1 : m === 12 ? y + 1 : y;
  const tm = cycle === "yearly" ? m : m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return `${ty}-${String(tm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function trialEnd() {
  return new Date(Date.now() + TRIAL_DAYS * 86_400_000);
}

/** Raise the next subscription invoice: the plan fee plus any online-booking commission not yet billed. */
export async function raiseInvoice(business: any) {
  const today = myNow().date;
  return tx(async (db) => {
    const open = (await db.query<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND status = 'due' LIMIT 1", [business.id]))[0];
    if (open) return open;
    const planCents = planPriceCents(business);
    const start = today;
    // A launch offer invoice carries commission only and does not start a paid period.
    const end = business.plan === "launch" ? today : periodEnd(start, business.billing_cycle);
    const seq = await nextNumber(db, "subinv");
    const inv = (
      await db.query<any>(
        `INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, due_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [`BKL-${today.slice(0, 7).replace("-", "")}-${String(seq).padStart(5, "0")}`, business.id, start, end, business.plan, planCents, addDays(today, GRACE_DAYS)]
      )
    )[0];
    const com = (
      await db.query<{ s: number }>(
        "WITH u AS (UPDATE commissions SET sub_invoice_id = $2 WHERE business_id = $1 AND sub_invoice_id IS NULL AND month < $3 RETURNING fee_cents) SELECT COALESCE(SUM(fee_cents),0)::int AS s FROM u",
        [business.id, inv.id, today.slice(0, 7)]
      )
    )[0].s;
    // Credits from refunded bookings come off the commission. A credit larger than what is owed waits for a later invoice.
    let net = com;
    for (const c of await db.query<any>("SELECT id, cents FROM commission_credits WHERE business_id = $1 AND sub_invoice_id IS NULL ORDER BY created_at", [business.id])) {
      if (c.cents > net) continue;
      net -= c.cents;
      await db.query("UPDATE commission_credits SET sub_invoice_id = $2 WHERE id = $1", [c.id, inv.id]);
    }
    return (await db.query<any>("UPDATE sub_invoices SET commission_cents = $2, total_cents = plan_cents + $2 WHERE id = $1 RETURNING *", [inv.id, net]))[0];
  });
}

/** Daily billing pass: end trials, renew periods, suspend accounts that stay unpaid past the grace period. */
/** With auto-renew on, a new invoice is paid from the saved card. A failure leaves the invoice to be paid by hand. */
async function autoCharge(inv: any) {
  if (!inv) return;
  const { chargeInvoice } = await import("@/lib/autopay");
  await chargeInvoice(inv.id).catch((err) => console.error("[billing] auto-renew charge failed:", (err as Error).message));
}

export async function runBilling() {
  const today = myNow().date;
  const due = await q<any>(
    `SELECT * FROM businesses WHERE (status = 'trial' AND trial_ends_at <= now())
        OR (status = 'active' AND plan <> 'launch' AND current_period_end IS NOT NULL AND current_period_end <= now())`
  );
  for (const b of due) {
    let biz = b;
    if (b.pending_plan || b.pending_cycle) {
      biz = (await q1<any>("UPDATE businesses SET plan = COALESCE(pending_plan, plan), billing_cycle = COALESCE(pending_cycle, billing_cycle), pending_plan = NULL, pending_cycle = NULL WHERE id = $1 RETURNING *", [b.id]))!;
    }
    const inv = await raiseInvoice(biz);
    await q("UPDATE businesses SET status = 'past_due' WHERE id = $1", [b.id]);
    await autoCharge(inv);
  }
  // Launch offer venues pay no subscription: each month they are invoiced for the commission of earlier months.
  const owing = await q<any>(
    `SELECT b.* FROM businesses b WHERE b.plan = 'launch' AND b.status = 'active'
       AND EXISTS (SELECT 1 FROM commissions c WHERE c.business_id = b.id AND c.sub_invoice_id IS NULL AND c.month < $1 AND c.fee_cents > 0)`,
    [today.slice(0, 7)]
  );
  for (const b of owing) {
    const inv = await raiseInvoice(b);
    await q("UPDATE businesses SET status = 'past_due' WHERE id = $1", [b.id]);
    await autoCharge(inv);
  }
  const late = await q<any>(
    "SELECT DISTINCT b.id FROM businesses b JOIN sub_invoices i ON i.business_id = b.id WHERE b.status = 'past_due' AND i.status = 'due' AND i.due_date < $1",
    [today]
  );
  for (const b of late) await q("UPDATE businesses SET status = 'suspended' WHERE id = $1", [b.id]);
  return { raised: due.length + owing.length, suspended: late.length };
}

/**
 * Remove the subscription fee from open invoices when a subscription is cancelled or a trial is extended.
 * Commission already earned and early exit fees stay payable: only an invoice with nothing left on it is voided.
 */
export async function dropPlanFees(businessId: string) {
  await q("UPDATE sub_invoices SET plan_cents = 0, total_cents = commission_cents, checkout_url = '' WHERE business_id = $1 AND status = 'due' AND plan <> 'exit'", [businessId]);
  await q("UPDATE sub_invoices SET status = 'void' WHERE business_id = $1 AND status = 'due' AND total_cents = 0", [businessId]);
  await q("UPDATE payments SET status = 'failed' WHERE business_id = $1 AND purpose = 'subscription' AND status = 'pending'", [businessId]);
}

function monthlyEquivalent(b: any) {
  const cents = planPriceCents(b);
  return b.billing_cycle === "yearly" ? cents / 12 : cents;
}

/**
 * Change package. What happens depends on where the business is in its billing:
 * - not in a paid period (trial, overdue, paused): the new package applies now and any open invoice follows it;
 * - in a paid period, moving up: it applies now and the difference for the rest of the period is invoiced;
 * - in a paid period, moving down or changing how often they pay: it applies from the next invoice.
 */
export async function changePlan(businessId: string, plan: PlanId, cycle: "monthly" | "yearly"): Promise<"now" | "upgrade_invoiced" | "next_period"> {
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [businessId]);
  if (!b) return "now";
  const newCycle = plan === "multi" ? "monthly" : cycle;
  // Checkout links made for the old terms must not settle anything.
  await q("UPDATE payments SET status = 'failed' WHERE business_id = $1 AND purpose = 'subscription' AND status = 'pending'", [businessId]);
  const inPaidPeriod = b.status === "active" && b.plan !== "launch" && b.current_period_end && new Date(b.current_period_end).getTime() > Date.now();

  if (!inPaidPeriod) {
    await q("UPDATE businesses SET plan = $2, billing_cycle = $3, pending_plan = NULL, pending_cycle = NULL, custom_price_cents = NULL WHERE id = $1", [businessId, plan, newCycle]);
    const now = (await q1<any>("SELECT * FROM businesses WHERE id = $1", [businessId]))!;
    const open = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND status = 'due' AND plan NOT IN ('exit','upgrade') AND plan_cents > 0", [businessId]);
    if (open) {
      const cents = planPriceCents(now);
      await q("UPDATE sub_invoices SET plan = $2, plan_cents = $3, total_cents = $3 + commission_cents, period_end = $4, checkout_url = '' WHERE id = $1", [open.id, plan, cents, periodEnd(open.period_start, now.billing_cycle)]);
    }
    return "now";
  }

  const target = { ...b, plan, billing_cycle: b.billing_cycle, custom_price_cents: null };
  const up = monthlyEquivalent(target) > monthlyEquivalent(b);
  if (!up) {
    await q("UPDATE businesses SET pending_plan = $2, pending_cycle = $3 WHERE id = $1", [businessId, plan, newCycle]);
    return "next_period";
  }
  // Moving up mid-period: charge the difference for the time left, on the current billing rhythm.
  const today = myNow().date;
  const end = new Date(b.current_period_end);
  const total = b.billing_cycle === "yearly" ? 365 : 30;
  const left = Math.max(0, Math.min(total, Math.ceil((end.getTime() - Date.now()) / 86_400_000)));
  const charge = Math.round(((planPriceCents(target) - planPriceCents(b)) * left) / total);
  await tx(async (db) => {
    await db.query("UPDATE businesses SET plan = $2, custom_price_cents = NULL, pending_plan = NULL, pending_cycle = $3 WHERE id = $1", [businessId, plan, newCycle === b.billing_cycle ? null : newCycle]);
    if (charge > 0) {
      const seq = await nextNumber(db, "subinv");
      await db.query(
        "INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, total_cents, due_date) VALUES ($1,$2,$3,$4,'upgrade',$5,$5,$6)",
        [`BKL-${today.slice(0, 7).replace("-", "")}-${String(seq).padStart(5, "0")}`, businessId, today, new Date(end.getTime() + 8 * 3600_000).toISOString().slice(0, 10), charge, addDays(today, GRACE_DAYS)]
      );
      await db.query("UPDATE businesses SET status = 'past_due' WHERE id = $1", [businessId]);
    }
  });
  return charge > 0 ? "upgrade_invoiced" : "now";
}
