import { NextResponse } from "next/server";
import { createResetToken } from "@/utils/db";
import { sendMail } from "@/lib/mail/smtp";
import { renderEmailLayout } from "@/lib/mail/templates";

export async function POST(request: Request) {
  const { email } = (await request.json()) as { email?: string };
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const token = createResetToken(email);
  if (token) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.bookitlah.my";
    const resetUrl = `${appUrl}/auth/create-password?token=${token}`;
    await sendMail({
      to: email,
      subject: "Reset your BookItLah password",
      html: renderEmailLayout({
        title: "Reset your password",
        bodyHtml: `<p>We received a request to reset your BookItLah password. This link expires in 1 hour.</p>`,
        ctaLabel: "Reset Password",
        ctaUrl: resetUrl,
      }),
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, message: "If the email exists, a reset link has been sent." });
}
