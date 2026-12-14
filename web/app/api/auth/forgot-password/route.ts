import { NextResponse } from "next/server";
import { createResetToken } from "@/utils/db";
import { sendMail } from "@/lib/mail/smtp";

export async function POST(request: Request) {
  const { email } = (await request.json()) as { email?: string };
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const token = createResetToken(email);
  if (token && process.env.SMTP_HOST && process.env.SMTP_PASS) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.bookitlah.my";
    const resetUrl = `${appUrl}/auth/create-password?token=${token}`;
    await sendMail({
      to: email,
      subject: "Reset your BookItLah password",
      html: `<p>Click below to reset your BookItLah password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, message: "If the email exists, a reset link has been sent." });
}
