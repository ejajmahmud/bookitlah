"use server";

import { q } from "@/lib/db";
import { back, int, str } from "@/lib/form";
import { normPromoCode, promoLabel } from "@/lib/promo";
import { audit, portalCtx } from "@/lib/session";
import { isDate, toCents } from "@/lib/util";

const HERE = "/portal/promos";

export async function savePromoAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const code = normPromoCode(str(fd, "code", 40));
  const kind = str(fd, "kind", 10) === "fixed" ? "fixed" : "percent";
  const value = int(fd, "value", 0);
  const maxRaw = str(fd, "max_uses", 10);
  const maxUses = maxRaw ? int(fd, "max_uses", 0) : null;
  const startsOn = str(fd, "starts_on", 10) || null;
  const endsOn = str(fd, "ends_on", 10) || null;
  const minCents = toCents(str(fd, "min", 12));

  if (!code) back(HERE, { err: "Use 3 to 20 letters and digits for the code, with no spaces or symbols." });
  if (kind === "percent" && (value < 1 || value > 100)) back(HERE, { err: "Enter a percentage between 1 and 100." });
  if (kind === "fixed" && (value < 1 || value > 100000)) back(HERE, { err: "Enter the discount in whole ringgit, at least RM1." });
  if (maxUses != null && (maxUses < 1 || maxUses > 1000000)) back(HERE, { err: "The use limit must be at least 1, or leave it empty for no limit." });
  if ((startsOn && !isDate(startsOn)) || (endsOn && !isDate(endsOn))) back(HERE, { err: "Enter valid dates." });
  if (startsOn && endsOn && endsOn < startsOn) back(HERE, { err: "The last day cannot be before the first day." });
  if (minCents < 0 || minCents > 100000000) back(HERE, { err: "Enter a valid minimum booking price." });

  const rows = await q(
    `INSERT INTO promo_codes (outlet_id, code, kind, value, max_uses, starts_on, ends_on, min_cents)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (outlet_id, code) DO NOTHING RETURNING id`,
    [ctx.outlet.id, code, kind, value, maxUses, startsOn, endsOn, minCents]
  );
  if (!rows.length) back(HERE, { err: `The code ${code} already exists for this outlet. Choose another code, or reactivate the existing one.` });
  await audit(ctx, "promo.create", `${code} ${promoLabel({ kind, value })}`);
  back(HERE, { ok: `Promo code ${code} is live. Customers can use it when they book online.` });
}

export async function togglePromoAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const active = str(fd, "active", 5) === "1";
  const rows = await q<any>("UPDATE promo_codes SET active = $3 WHERE id = $1 AND outlet_id = $2 RETURNING code", [str(fd, "id", 60), ctx.outlet.id, active]);
  if (!rows.length) back(HERE, { err: "That promo code was not found." });
  await audit(ctx, active ? "promo.activate" : "promo.deactivate", rows[0].code);
  back(HERE, { ok: active ? `${rows[0].code} is active again.` : `${rows[0].code} is switched off. Bookings already made keep their discount.` });
}
