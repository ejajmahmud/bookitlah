import { q, q1, tx } from "@/lib/db";
import { nextNumber } from "@/lib/booking";
import { GRACE_DAYS, planPriceCents, TRIAL_DAYS, type PlanId } from "@/lib/plans";
import { addDays, myNow } from "@/lib/util";

function periodEnd(start: string, cycle: string) {
  const d = new Date(`${start}T00:00:00Z`);
  if (cycle === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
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
    return (await db.query<any>("UPDATE sub_invoices SET commission_cents = $2, total_cents = plan_cents + $2 WHERE id = $1 RETURNING *", [inv.id, com]))[0];
  });
}

/** Daily billing pass: end trials, renew periods, suspend accounts that stay unpaid past the grace period. */
export async function runBilling() {
  const today = myNow().date;
  const due = await q<any>(
    `SELECT * FROM businesses WHERE (status = 'trial' AND trial_ends_at <= now())
        OR (status = 'active' AND plan <> 'launch' AND current_period_end IS NOT NULL AND current_period_end <= now())`
  );
  for (const b of due) {
    await raiseInvoice(b);
    await q("UPDATE businesses SET status = 'past_due' WHERE id = $1", [b.id]);
  }
  // Launch offer venues pay no subscription: each month they are invoiced for the commission of earlier months.
  const owing = await q<any>(
    `SELECT b.* FROM businesses b WHERE b.plan = 'launch' AND b.status = 'active'
       AND EXISTS (SELECT 1 FROM commissions c WHERE c.business_id = b.id AND c.sub_invoice_id IS NULL AND c.month < $1 AND c.fee_cents > 0)`,
    [today.slice(0, 7)]
  );
  for (const b of owing) {
    await raiseInvoice(b);
    await q("UPDATE businesses SET status = 'past_due' WHERE id = $1", [b.id]);
  }
  const late = await q<any>(
    "SELECT DISTINCT b.id FROM businesses b JOIN sub_invoices i ON i.business_id = b.id WHERE b.status = 'past_due' AND i.status = 'due' AND i.due_date < $1",
    [today]
  );
  for (const b of late) await q("UPDATE businesses SET status = 'suspended' WHERE id = $1", [b.id]);
  return { raised: due.length + owing.length, suspended: late.length };
}

export async function changePlan(businessId: string, plan: PlanId, cycle: "monthly" | "yearly") {
  await q("UPDATE businesses SET plan = $2, billing_cycle = $3 WHERE id = $1", [businessId, plan, plan === "multi" ? "monthly" : cycle]);
  // An unpaid invoice follows the new plan.
  const b = await q1<any>("SELECT * FROM businesses WHERE id = $1", [businessId]);
  const open = await q1<any>("SELECT * FROM sub_invoices WHERE business_id = $1 AND status = 'due'", [businessId]);
  if (b && open) {
    const cents = planPriceCents(b);
    await q("UPDATE sub_invoices SET plan = $2, plan_cents = $3, total_cents = $3 + commission_cents, period_end = $4, checkout_url = '' WHERE id = $1", [
      open.id,
      plan,
      cents,
      periodEnd(open.period_start, b.billing_cycle),
    ]);
  }
}
