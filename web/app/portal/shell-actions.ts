"use server";

import { str } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

async function referer(fallback = "/portal") {
  const ref = (await headers()).get("referer");
  try {
    if (ref) return new URL(ref).pathname;
  } catch {}
  return fallback;
}

export async function switchOutletAction(fd: FormData) {
  const ctx = await portalCtx({ allowSuspended: true });
  const id = str(fd, "outlet");
  if (ctx.outlets.some((o) => o.id === id)) (await cookies()).set("bkl_outlet", id, { path: "/", maxAge: 31536000, sameSite: "lax", httpOnly: true });
  redirect(await referer());
}

export async function stopImpersonatingAction() {
  (await cookies()).delete("bkl_imp");
  redirect("/hq");
}
