import { appUrl } from "@/lib/util";
import { NextResponse } from "next/server";
import { verifyToken } from "../actions";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const ok = await verifyToken(token);
  const msg = ok ? "ok=" + encodeURIComponent("Email confirmed. Thank you.") : "err=" + encodeURIComponent("That confirmation link has expired or was already used.");
  return NextResponse.redirect(`${appUrl()}/go?${msg}`);
}
