"use server";

import { back } from "@/lib/form";
import { markAllRead } from "@/lib/notifications";
import { portalCtx } from "@/lib/session";

export async function markAllReadAction() {
  const ctx = await portalCtx({ allowSuspended: true });
  const n = await markAllRead(ctx.business.id, ctx.outlets.map((o) => o.id));
  back("/portal/notifications", { ok: n ? `${n} notification${n === 1 ? "" : "s"} marked as read.` : "Everything was already read." });
}
