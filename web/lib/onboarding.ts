import { tx, type Queryable } from "@/lib/db";
import { periodEnd, trialEnd } from "@/lib/billing";
import { nextNumber } from "@/lib/booking";
import { DEFAULT_HOURS } from "@/lib/booking";
import { INDUSTRIES, type IndustryId, industryId, isIndustry } from "@/lib/industries";
import { myNow, slugify } from "@/lib/util";

export const CATEGORIES = {
  sports: { label: "Sports venue", unit: "Court", kind: "court", slot: 60, image: "/images/venues/futsal.jpg" },
  barber: { label: "Barbershop", unit: "Chair", kind: "chair", slot: 30, image: "/images/venues/barber-1.jpg" },
  gaming: { label: "Gaming centre", unit: "Station", kind: "station", slot: 60, image: "/images/venues/gaming-1.jpg" },
  salon: { label: "Salon or spa", unit: "Chair", kind: "chair", slot: 30, image: "/images/venues/salon-1.jpg" },
  other: { label: "Something else", unit: "Room", kind: "room", slot: 60, image: "/images/venues/salon-2.jpg" },
} as const;

export type Category = keyof typeof CATEGORIES;

export async function uniqueSlug(db: Queryable, name: string) {
  const base = slugify(name) || "venue";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if ((await db.query("SELECT 1 FROM outlets WHERE slug = $1", [slug])).length === 0) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createOutlet(db: Queryable, businessId: string, o: { name: string; category?: Category; industry?: string; area?: string; address?: string; phone?: string; units?: number }) {
  // The industry decides the words, the starting services and what can be booked. Older callers pass only the broad group.
  const id: IndustryId = isIndustry(o.industry ?? "") ? (o.industry as IndustryId) : industryId({ category: o.category ?? "sports" });
  const ind = INDUSTRIES[id];
  const category: Category = o.category && o.category in CATEGORIES && !isIndustry(o.industry ?? "") ? o.category : ind.group;
  const outlet = (
    await db.query<any>(
      `INSERT INTO outlets (business_id, name, slug, category, industry, area, address, phone, cover_image, open_hours, slot_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [businessId, o.name.trim(), await uniqueSlug(db, o.name), category, id, o.area ?? "", o.address ?? "", o.phone ?? "", ind.image, JSON.stringify(DEFAULT_HOURS), ind.slot]
    )
  )[0];
  const units = Math.min(20, Math.max(1, o.units ?? 2));
  let sort = 0;
  for (let i = 1; i <= units; i++) {
    await db.query("INSERT INTO resources (outlet_id, name, kind, sort) VALUES ($1,$2,$3,$4)", [outlet.id, `${ind.unit} ${i}`, ind.kind, ++sort]);
  }
  for (const x of (ind as { extraUnits?: { name: string; kind: string }[] }).extraUnits ?? []) {
    await db.query("INSERT INTO resources (outlet_id, name, kind, sort) VALUES ($1,$2,$3,$4)", [outlet.id, x.name, x.kind, ++sort]);
  }
  sort = 0;
  for (const s of ind.starter as import("@/lib/industries").StarterService[]) {
    await db.query(
      `INSERT INTO services (outlet_id, name, duration_min, price_cents, resource_kind, sort, per_person, min_pax, max_pax, weekend_price_cents, description, kind)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [outlet.id, s.name, s.min, s.cents, s.on ?? ind.kind, sort++, Boolean(s.perPerson), s.minPax ?? 1, s.maxPax ?? Math.max(1, s.minPax ?? 1), s.weekendCents ?? null, s.description ?? "", s.kind ?? "session"]
    );
  }
  return outlet;
}

/**
 * Create a business with its first outlet, and make the user its owner.
 * "buy" (the default way in) leaves it unpaid until the first invoice is settled; "trial" starts the 14 day trial.
 */
export async function createBusiness(
  user: { id: string; name: string; email: string },
  input: { name: string; category?: Category; industry?: string; area?: string; address?: string; phone?: string; units?: number; plan?: string; mode?: "trial" | "buy"; cycle?: string; orderToken?: string }
) {
  return tx(async (db) => {
    // A package paid for before sign-up: the order decides the package, and is used once.
    let order: any = null;
    if (input.orderToken) {
      order = (await db.query<any>("SELECT * FROM plan_orders WHERE token = $1 AND status = 'paid' FOR UPDATE", [input.orderToken]))[0];
      if (!order) throw new OrderGone();
    }
    const want = order ? order.plan : input.plan;
    const plan = ["starter", "pro", "multi"].includes(want ?? "") ? want : "starter";
    const buy = input.mode === "buy";
    const cycle = (order ? order.cycle : input.cycle) === "yearly" && plan !== "multi" ? "yearly" : "monthly";
    let business = (
      await db.query<any>("INSERT INTO businesses (name, owner_user_id, plan, status, trial_ends_at, billing_cycle) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *", [input.name.trim(), user.id, plan, order ? "active" : buy ? "unpaid" : "trial", order || buy ? null : trialEnd(), cycle])
    )[0];
    await db.query("INSERT INTO members (business_id, user_id, name, email, role) VALUES ($1,$2,$3,$4,'owner')", [business.id, user.id, user.name || "Owner", user.email]);
    const outlet = await createOutlet(db, business.id, { ...input, name: input.name });
    let invoice: any = null;
    if (order) {
      // The paid period starts the day the business is created, so none of it is lost between paying and signing up.
      const today = myNow().date;
      const end = periodEnd(today, cycle);
      const seq = await nextNumber(db, "subinv");
      invoice = (
        await db.query<any>(
          `INSERT INTO sub_invoices (number, business_id, period_start, period_end, plan, plan_cents, total_cents, status, due_date, paid_at)
           VALUES ($1,$2,$3,$4,$5,$6,$6,'paid',$3,now()) RETURNING *`,
          [`BKL-${today.slice(0, 7).replace("-", "")}-${String(seq).padStart(5, "0")}`, business.id, today, end, plan, order.amount_cents]
        )
      )[0];
      await db.query("UPDATE payments SET business_id = $2, sub_invoice_id = $3, purpose = 'subscription' WHERE id = $1", [order.payment_id, business.id, invoice.id]);
      await db.query("UPDATE plan_orders SET status = 'claimed', business_id = $2, claimed_at = now() WHERE id = $1", [order.id, business.id]);
      business = (await db.query<any>("UPDATE businesses SET current_period_end = $2 WHERE id = $1 RETURNING *", [business.id, new Date(`${end}T16:00:00Z`)]))[0];
    }
    return { business, outlet, invoice };
  });
}

/** The paid order is missing, not yet paid, or already used for another business. */
export class OrderGone extends Error {}
