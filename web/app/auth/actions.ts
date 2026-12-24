"use server";

import { googleEnabled, signIn, signOut } from "@/auth";
import { consumeToken, createUser, findUserByEmail, issueToken, markVerified, rateLimit, setPassword } from "@/lib/accounts";
import { back, str } from "@/lib/form";
import { sendEmail } from "@/lib/notify";
import { audit, clientIp } from "@/lib/session";
import { appUrl, escapeHtml } from "@/lib/util";
import { AuthError } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

function safeNext(next: string, fallback = "/go") {
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/**
 * Where a sign-in lands. A specific page the person was trying to reach is kept.
 * A generic home is replaced by /go, which sends venue teams to the portal, Zylax to HQ and customers to their bookings.
 */
function afterSignIn(next: string) {
  const path = next.split("?")[0].replace(/\/+$/, "") || "/";
  return ["/", "/my", "/account", "/onboarding", "/portal", "/hq", "/go"].includes(path) || path.startsWith("/auth") ? "/go" : next;
}

function passwordProblem(p: string) {
  if (p.length < 8) return "Use at least 8 characters for your password.";
  if (p.length > 72) return "That password is too long.";
  if (!/[a-zA-Z]/.test(p) || !/[0-9]/.test(p)) return "Use both letters and numbers in your password.";
  return null;
}

export async function loginAction(fd: FormData) {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const next = safeNext(str(fd, "next"));
  const here = `/auth/login?next=${encodeURIComponent(next)}`;
  if (!email || !password) back(here, { err: "Enter your email and password." });
  try {
    await signIn("credentials", { email, password, redirectTo: afterSignIn(next) });
  } catch (e) {
    if (e instanceof AuthError) back(here, { err: "That email and password do not match, or the account is locked for a few minutes after too many tries." });
    throw e;
  }
}

export async function googleAction(fd: FormData) {
  if (!googleEnabled) back("/auth/login", { err: "Google sign-in is not available right now." });
  await signIn("google", { redirectTo: afterSignIn(safeNext(str(fd, "next"))) });
}

export async function logoutAction() {
  const jar = await cookies();
  jar.delete("bkl_imp");
  jar.delete("bkl_biz");
  jar.delete("bkl_outlet");
  await signOut({ redirectTo: "/" });
}

async function sendVerify(user: { id: string; email: string; name: string }) {
  const token = await issueToken(user.id, "verify", 60 * 24 * 3);
  await sendEmail({ kind: "verify" }, user.email, "Confirm your BookItLah email", {
    title: `Welcome, ${escapeHtml(user.name)}`,
    bodyHtml: "<p>Confirm your email address so we can send your tickets, invoices and booking reminders to the right place.</p>",
    ctaLabel: "Confirm email",
    ctaUrl: `${appUrl()}/auth/verify?token=${token}`,
  });
}

export async function registerAction(fd: FormData) {
  const name = str(fd, "name", 80);
  const email = str(fd, "email", 160).toLowerCase();
  const phone = str(fd, "phone", 20);
  const password = String(fd.get("password") ?? "");
  const business = str(fd, "as") === "business";
  const next = safeNext(str(fd, "next"), business ? "/onboarding" : "/my");
  const here = `/auth/register?${business ? "as=business&" : ""}${next.includes("offer=launch") ? "offer=launch&" : ""}next=${encodeURIComponent(next)}`;
  if (!(await rateLimit(`register:${await clientIp()}`, 10, 3600))) back(here, { err: "Too many sign-ups from this connection. Try again later." });
  if (name.length < 2) back(here, { err: "Enter your name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back(here, { err: "Enter a valid email address." });
  const problem = passwordProblem(password);
  if (problem) back(here, { err: problem });
  if (fd.get("terms") !== "on") back(here, { err: "Please accept the terms and privacy policy to continue." });
  let user;
  try {
    user = await createUser({ name, email, phone, password });
  } catch (e) {
    if ((e as Error).message === "EMAIL_EXISTS") back(here, { err: "An account with that email already exists. Sign in instead." });
    throw e;
  }
  await sendVerify(user).catch(() => {});
  await audit({ user: { id: user.id, email: user.email, name: user.name, isHq: false } }, "account.created");
  await signIn("credentials", { email, password, redirectTo: next });
}

export async function forgotAction(fd: FormData) {
  const email = str(fd, "email", 160).toLowerCase();
  if (email && (await rateLimit(`forgot:${email}`, 3, 3600))) {
    const user = await findUserByEmail(email);
    if (user) {
      const token = await issueToken(user.id, "reset", 60);
      await sendEmail({ kind: "reset" }, user.email, "Reset your BookItLah password", {
        title: "Reset your password",
        bodyHtml: "<p>We received a request to set a new password for your BookItLah account. The link works once and expires in 1 hour.</p><p>If you did not ask for this, you can ignore this email.</p>",
        ctaLabel: "Set a new password",
        ctaUrl: `${appUrl()}/auth/create-password?token=${token}`,
      });
    }
  }
  // Same answer whether or not the account exists.
  back("/auth/forgot-password", { ok: "If that email has an account, a reset link is on its way. Check your inbox and spam folder." });
}

export async function resetAction(fd: FormData) {
  const token = str(fd, "token", 200);
  const password = String(fd.get("password") ?? "");
  const here = `/auth/create-password?token=${encodeURIComponent(token)}`;
  if (password !== String(fd.get("confirm") ?? "")) back(here, { err: "The two passwords do not match." });
  const problem = passwordProblem(password);
  if (problem) back(here, { err: problem });
  const userId = await consumeToken(token, "reset");
  if (!userId) back("/auth/forgot-password", { err: "That link has expired or was already used. Request a new one." });
  await setPassword(userId, password);
  redirect("/auth/login?ok=" + encodeURIComponent("Password updated. Sign in with your new password."));
}

export async function verifyToken(token: string) {
  const userId = await consumeToken(token, "verify");
  if (userId) await markVerified(userId);
  return Boolean(userId);
}
