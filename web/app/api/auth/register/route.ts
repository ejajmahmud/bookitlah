import { NextResponse } from "next/server";
import { createUser } from "@/utils/db";
import { sendMail } from "@/lib/mail/smtp";
import { renderEmailLayout } from "@/lib/mail/templates";

export async function POST(request: Request) {
  try {
    const { name, email, password } = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };

    if (!name || !email || !password || password.length < 8) {
      return NextResponse.json({ error: "Name, email, and 8+ char password required" }, { status: 400 });
    }

    const user = await createUser(name, email, password);

    await sendMail({
      to: user.email,
      subject: "Welcome to BookItLah",
      html: renderEmailLayout({
        title: `Welcome, ${user.name}!`,
        bodyHtml: `<p>Your BookItLah account is ready. You can now manage bookings, Counter POS, staff commissions, and DuitNow QR deposits.</p>`,
        ctaLabel: "Open Dashboard",
        ctaUrl: "https://www.bookitlah.my/auth/login",
      }),
    }).catch(() => {});

    return NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    const msg = err instanceof Error && err.message === "EMAIL_EXISTS" ? "Email already registered" : "Registration failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
