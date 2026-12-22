"use server";

import { q } from "@/lib/db";
import { rateLimit } from "@/lib/accounts";
import { back, str } from "@/lib/form";
import { sendEmail } from "@/lib/notify";
import { clientIp } from "@/lib/session";
import { escapeHtml } from "@/lib/util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export async function setLangAction(fd: FormData) {
  const lang = str(fd, "lang");
  (await cookies()).set("bkl_lang", ["ms", "zh"].includes(lang) ? lang : "en", { maxAge: 31536000, path: "/", sameSite: "lax" });
  const ref = (await headers()).get("referer");
  let path = "/";
  try {
    if (ref) path = new URL(ref).pathname + new URL(ref).search;
  } catch {}
  redirect(path);
}

export async function contactAction(fd: FormData) {
  if (str(fd, "website")) back("/contact", { ok: "Thanks. We will be in touch soon." }); // honeypot
  if (!(await rateLimit(`contact:${await clientIp()}`, 5, 3600))) back("/contact", { err: "Too many messages from this connection. Please try again later." });
  const name = str(fd, "name", 80);
  const email = str(fd, "email", 160);
  const phone = str(fd, "phone", 30);
  const business = str(fd, "business", 120);
  const message = str(fd, "message", 2000);
  if (name.length < 2 || (!email && !phone)) back("/contact", { err: "Tell us your name and an email or phone number to reach you." });
  await q("INSERT INTO leads (name, email, phone, business, message) VALUES ($1,$2,$3,$4,$5)", [name, email, phone, business, message]);
  await sendEmail({ kind: "lead" }, process.env.SALES_EMAIL ?? "hello@bookitlah.my", `New enquiry from ${name}`, {
    title: "New enquiry from the website",
    bodyHtml: `<p><strong>${escapeHtml(name)}</strong><br>${escapeHtml(business)}<br>${escapeHtml(email)} ${escapeHtml(phone)}</p><p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
  }).catch(() => {});
  back("/contact", { ok: "Thanks. We reply within one working day, usually much sooner." });
}
