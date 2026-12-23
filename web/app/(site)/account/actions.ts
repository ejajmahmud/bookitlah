"use server";

import { signOut } from "@/auth";
import { changePassword, issueToken, rateLimit } from "@/lib/accounts";
import { q } from "@/lib/db";
import { back, str } from "@/lib/form";
import { sendEmail } from "@/lib/notify";
import { audit, requireUser } from "@/lib/session";
import { appUrl, escapeHtml, normPhone } from "@/lib/util";

export async function saveProfileAction(fd: FormData) {
  const user = await requireUser("/account");
  const name = str(fd, "name", 80);
  if (name.length < 2) back("/account", { err: "Enter your name." });
  await q("UPDATE users SET name = $2, phone = $3 WHERE id = $1", [user.id, name, normPhone(str(fd, "phone", 30))]);
  await q("UPDATE members SET name = $2 WHERE user_id = $1", [user.id, name]);
  back("/account", { ok: "Profile saved." });
}

export async function changePasswordAction(fd: FormData) {
  const user = await requireUser("/account");
  const next = String(fd.get("next") ?? "");
  if (!(await rateLimit(`pw:${user.id}`, 6, 900))) back("/account", { err: "Too many attempts. Try again in a few minutes." });
  if (next !== String(fd.get("confirm") ?? "")) back("/account", { err: "The two new passwords do not match." });
  if (next.length < 8 || next.length > 72 || !/[a-zA-Z]/.test(next) || !/[0-9]/.test(next)) back("/account", { err: "Use at least 8 characters, with letters and numbers." });
  if (!(await changePassword(user.id, String(fd.get("current") ?? ""), next))) back("/account", { err: "Your current password is not correct." });
  await audit({ user }, "account.password_changed");
  await sendEmail({ kind: "security" }, user.email, "Your BookItLah password was changed", {
    title: "Your password was changed",
    bodyHtml: "<p>The password for your BookItLah account was just changed, and every device was signed out.</p><p>If this was not you, reset your password now and contact hello@bookitlah.my.</p>",
    ctaLabel: "Reset password",
    ctaUrl: `${appUrl()}/auth/forgot-password`,
  }).catch(() => {});
  await signOut({ redirectTo: "/auth/login?ok=" + encodeURIComponent("Password changed. Sign in with your new password.") });
}

export async function resendVerifyAction() {
  const user = await requireUser("/account");
  if (!(await rateLimit(`verify:${user.id}`, 3, 3600))) back("/account", { err: "A confirmation email was sent recently. Check your inbox and spam folder." });
  const token = await issueToken(user.id, "verify", 60 * 24 * 3);
  const ok = await sendEmail({ kind: "verify" }, user.email, "Confirm your BookItLah email", {
    title: `Confirm your email, ${escapeHtml(user.name)}`,
    bodyHtml: "<p>Confirm your email address so tickets, invoices and reminders reach you, and so earlier bookings made with this email appear in your account.</p>",
    ctaLabel: "Confirm email",
    ctaUrl: `${appUrl()}/auth/verify?token=${token}`,
  });
  back("/account", ok ? { ok: `Confirmation email sent to ${user.email}.` } : { err: "The email could not be sent. Please try again later." });
}
