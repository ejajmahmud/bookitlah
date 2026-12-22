import { tx, type Queryable } from "@/lib/db";
import { trialEnd } from "@/lib/billing";
import { DEFAULT_HOURS } from "@/lib/booking";
import { slugify } from "@/lib/util";

export const CATEGORIES = {
  sports: { label: "Sports venue", unit: "Court", kind: "court", slot: 60, image: "/images/venues/futsal.jpg" },
  barber: { label: "Barbershop", unit: "Chair", kind: "chair", slot: 30, image: "/images/venues/barber-1.jpg" },
  gaming: { label: "Gaming centre", unit: "Station", kind: "station", slot: 60, image: "/images/venues/gaming-1.jpg" },
  salon: { label: "Salon or spa", unit: "Chair", kind: "chair", slot: 30, image: "/images/venues/salon-1.jpg" },
  other: { label: "Something else", unit: "Room", kind: "room", slot: 60, image: "/images/venues/salon-2.jpg" },
} as const;

export type Category = keyof typeof CATEGORIES;

const STARTER_SERVICES: Record<Category, { name: string; min: number; cents: number }[]> = {
  sports: [{ name: "Court hire, 1 hour", min: 60, cents: 80_00 }, { name: "Court hire, 2 hours", min: 120, cents: 150_00 }],
  barber: [{ name: "Haircut", min: 30, cents: 25_00 }, { name: "Haircut and shave", min: 45, cents: 40_00 }],
  gaming: [{ name: "Station, 1 hour", min: 60, cents: 8_00 }, { name: "Station, 3 hours", min: 180, cents: 20_00 }],
  salon: [{ name: "Wash and blow dry", min: 45, cents: 45_00 }, { name: "Cut and style", min: 60, cents: 80_00 }],
  other: [{ name: "Session, 1 hour", min: 60, cents: 50_00 }, { name: "Session, 2 hours", min: 120, cents: 90_00 }],
};

export async function uniqueSlug(db: Queryable, name: string) {
  const base = slugify(name) || "venue";
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if ((await db.query("SELECT 1 FROM outlets WHERE slug = $1", [slug])).length === 0) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createOutlet(db: Queryable, businessId: string, o: { name: string; category: Category; area?: string; address?: string; phone?: string; units?: number }) {
  const cat = CATEGORIES[o.category] ?? CATEGORIES.sports;
  const outlet = (
    await db.query<any>(
      `INSERT INTO outlets (business_id, name, slug, category, area, address, phone, cover_image, open_hours, slot_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [businessId, o.name.trim(), await uniqueSlug(db, o.name), o.category, o.area ?? "", o.address ?? "", o.phone ?? "", cat.image, JSON.stringify(DEFAULT_HOURS), cat.slot]
    )
  )[0];
  const units = Math.min(20, Math.max(1, o.units ?? 2));
  for (let i = 1; i <= units; i++) {
    await db.query("INSERT INTO resources (outlet_id, name, kind, sort) VALUES ($1,$2,$3,$4)", [outlet.id, `${cat.unit} ${i}`, cat.kind, i]);
  }
  let sort = 0;
  for (const s of STARTER_SERVICES[o.category] ?? STARTER_SERVICES.sports) {
    await db.query("INSERT INTO services (outlet_id, name, duration_min, price_cents, sort) VALUES ($1,$2,$3,$4,$5)", [outlet.id, s.name, s.min, s.cents, sort++]);
  }
  return outlet;
}

/** Create a business on a 14 day trial with its first outlet, and make the user its owner. */
export async function createBusiness(user: { id: string; name: string; email: string }, input: { name: string; category: Category; area?: string; address?: string; phone?: string; units?: number; plan?: string }) {
  return tx(async (db) => {
    const plan = ["starter", "pro", "multi"].includes(input.plan ?? "") ? input.plan : "starter";
    const business = (
      await db.query<any>("INSERT INTO businesses (name, owner_user_id, plan, status, trial_ends_at) VALUES ($1,$2,$3,'trial',$4) RETURNING *", [input.name.trim(), user.id, plan, trialEnd()])
    )[0];
    await db.query("INSERT INTO members (business_id, user_id, name, email, role) VALUES ($1,$2,$3,$4,'owner')", [business.id, user.id, user.name || "Owner", user.email]);
    const outlet = await createOutlet(db, business.id, { ...input, name: input.name });
    return { business, outlet };
  });
}
