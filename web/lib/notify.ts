import { q } from "@/lib/db";
import { sendMail } from "@/lib/mail/smtp";
import { renderEmailLayout } from "@/lib/mail/templates";
import { normPhone } from "@/lib/util";

interface Scope {
  businessId?: string | null;
  outletId?: string | null;
  kind: string;
}

async function log(scope: Scope, channel: string, recipient: string, body: string, status: string, error = "", direction = "out") {
  await q(
    "INSERT INTO messages (business_id, outlet_id, channel, direction, recipient, kind, body, status, error) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [scope.businessId ?? null, scope.outletId ?? null, channel, direction, recipient, scope.kind, body.slice(0, 2000), status, error.slice(0, 300)]
  ).catch(() => {});
}

export function mailConfigured() {
  return Boolean((process.env.M365_TENANT_ID && process.env.M365_CLIENT_ID && process.env.M365_CLIENT_SECRET) || (process.env.SMTP_HOST && process.env.SMTP_PASS));
}

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
}

export async function sendEmail(
  scope: Scope,
  to: string,
  subject: string,
  mail: { title: string; bodyHtml: string; ctaLabel?: string; ctaUrl?: string }
) {
  if (!to) return false;
  if (!mailConfigured()) {
    await log(scope, "email", to, subject, "not_configured");
    return false;
  }
  try {
    await sendMail({ to, subject, html: renderEmailLayout(mail) });
    await log(scope, "email", to, subject, "sent");
    return true;
  } catch (err) {
    await log(scope, "email", to, subject, "failed", String((err as Error).message));
    return false;
  }
}

/**
 * Send a WhatsApp message through the Meta Cloud API.
 * Replies inside a customer's 24 hour window go as plain text. Messages we start ourselves
 * (reminders, offers) need an approved template, named in WHATSAPP_TEMPLATE, with one body variable.
 */
export async function sendWhatsApp(scope: Scope, to: string, body: string, opts: { reply?: boolean } = {}) {
  const phone = normPhone(to);
  if (!phone) return false;
  if (!whatsappConfigured()) {
    await log(scope, "whatsapp", phone, body, "not_configured");
    return false;
  }
  const template = process.env.WHATSAPP_TEMPLATE;
  const payload =
    opts.reply || !template
      ? { messaging_product: "whatsapp", to: phone, type: "text", text: { body } }
      : {
          messaging_product: "whatsapp",
          to: phone,
          type: "template",
          template: {
            name: template,
            language: { code: process.env.WHATSAPP_TEMPLATE_LANG ?? "en" },
            components: [{ type: "body", parameters: [{ type: "text", text: body.replace(/\s*\n\s*/g, " | ").slice(0, 1000) }] }],
          },
        };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await log(scope, "whatsapp", phone, body, "failed", `${res.status} ${(await res.text()).slice(0, 200)}`);
      return false;
    }
    await log(scope, "whatsapp", phone, body, "sent");
    return true;
  } catch (err) {
    await log(scope, "whatsapp", phone, body, "failed", String((err as Error).message));
    return false;
  }
}

export async function logInbound(scope: Scope, from: string, body: string) {
  await log(scope, "whatsapp", from, body, "received", "", "in");
}

/** Reach a customer on WhatsApp when the plan allows it and it works, otherwise by email. */
export async function reachCustomer(
  scope: Scope & { whatsapp: boolean },
  c: { phone?: string; email?: string },
  text: string,
  mail: { subject: string; title: string; bodyHtml: string; ctaLabel?: string; ctaUrl?: string }
) {
  let sent = false;
  if (scope.whatsapp && c.phone) sent = await sendWhatsApp(scope, c.phone, text);
  if (!sent && c.email) sent = await sendEmail(scope, c.email, mail.subject, mail);
  return sent;
}
