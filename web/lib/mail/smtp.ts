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
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER ?? "support@zylax.com.my";
  const pass = process.env.SMTP_PASS;

  if (!host || !pass) {
    throw new Error("SMTP_HOST or SMTP_PASS is not configured");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter.sendMail({
    from: `"BookItLah" <${user}>`,
    to,
    subject,
    html,
  });
}
