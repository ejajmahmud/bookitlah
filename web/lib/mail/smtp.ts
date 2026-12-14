import nodemailer from "nodemailer";

export async function sendMail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  // 1. Microsoft 365 Graph API (works even with Security Defaults ON)
  const tenantId = process.env.M365_TENANT_ID;
  const clientId = process.env.M365_CLIENT_ID;
  const clientSecret = process.env.M365_CLIENT_SECRET;
  const sender = process.env.M365_SENDER ?? process.env.SMTP_USER ?? "support@zylax.com.my";

  if (tenantId && clientId && clientSecret) {
    const tokenRes = await fetch(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          scope: "https://graph.microsoft.com/.default",
          grant_type: "client_credentials",
        }),
      }
    );
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error("Failed to acquire Microsoft Graph token");
    }

    const mailRes = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: "HTML", content: html },
            toRecipients: [{ emailAddress: { address: to } }],
          },
          saveToSentItems: true,
        }),
      }
    );
    if (!mailRes.ok) {
      throw new Error(`Microsoft Graph sendMail failed: ${mailRes.status}`);
    }
    return { ok: true, provider: "microsoft-graph" };
  }

  // 2. Fallback: Standard SMTP
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER ?? "support@zylax.com.my";
  const pass = process.env.SMTP_PASS;

  if (!host || !pass) {
    throw new Error("Neither Microsoft 365 Graph nor SMTP credentials are configured");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter.sendMail({
    from: `"BookItLah Support" <${user}>`,
    to,
    subject,
    html,
  });
}
