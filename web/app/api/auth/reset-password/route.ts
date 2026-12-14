import { NextResponse } from "next/server";
import { resetPasswordWithToken } from "@/utils/db";

export async function POST(request: Request) {
  const { token, password } = (await request.json()) as { token?: string; password?: string };
  if (!token || !password || password.length < 8) {
    return NextResponse.json({ error: "Valid token and 8+ char password required" }, { status: 400 });
  }

  const ok = resetPasswordWithToken(token, password);
  if (!ok) {
    return NextResponse.json({ error: "Invalid or expired reset token" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
