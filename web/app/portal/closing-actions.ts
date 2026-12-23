"use server";

import { closingDifference, saveClosing } from "@/lib/closing";
import { back, str } from "@/lib/form";
import { audit, portalCtx } from "@/lib/session";
import { isDate, myNow, rm, toCents } from "@/lib/util";

const MONEY = /^\d{1,7}(\.\d{1,2})?$/;

export async function saveClosingAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const date = str(fd, "date", 10);
  if (!isDate(date) || date > myNow().date) back("/portal/closing", { err: "Choose today or an earlier date." });
  const here = `/portal/closing?date=${date}`;
  const counted = str(fd, "counted", 20).replace(/,/g, "");
  const float = str(fd, "float", 20).replace(/,/g, "") || "0";
  if (!MONEY.test(counted)) back(here, { err: "Enter the cash counted as an amount, for example 350.50." });
  if (!MONEY.test(float)) back(here, { err: "Enter the opening float as an amount, for example 100." });
  const row = await saveClosing(ctx.outlet.id, date, {
    countedCents: toCents(counted),
    floatCents: toCents(float),
    note: str(fd, "note", 300),
    byName: ctx.user.name || ctx.user.email,
  });
  const diff = closingDifference(row.counted_cents, row.float_cents, row.expected_cents);
  await audit(ctx, "closing.saved", `${date} expected ${rm(row.expected_cents)} counted ${rm(row.counted_cents)} float ${rm(row.float_cents)}`);
  back(here, { ok: diff.state === "balanced" ? "Closing saved. The till is balanced." : `Closing saved. The till is ${diff.label.toLowerCase()} by ${rm(Math.abs(diff.cents))}.` });
}
