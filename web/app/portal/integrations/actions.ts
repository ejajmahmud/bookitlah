"use server";

import { q, q1 } from "@/lib/db";
import { back, str } from "@/lib/form";
import { posProvider } from "@/lib/integrations";
import { sendEmail } from "@/lib/notify";
import { audit, portalCtx } from "@/lib/session";
import { escapeHtml } from "@/lib/util";

const HERE = "/portal/integrations";

/** Register interest in connecting a POS. It goes to Zylax, who decide which connector to build next. */
export async function requestIntegrationAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const provider = posProvider(str(fd, "provider", 20));
  if (!provider) back(HERE, { err: "Choose a POS from the list." });
  const posName = provider.key === "other" ? str(fd, "pos_name", 80) : provider.name;
  if (!posName) back(HERE, { err: "Enter the name of your POS." });
  const contact = str(fd, "contact", 120);
  const note = str(fd, "note", 500);
  const dup = await q1("SELECT 1 FROM integration_requests WHERE business_id = $1 AND provider = $2 AND lower(pos_name) = lower($3)", [ctx.business.id, provider.key, posName]);
  if (dup) back(HERE, { ok: `Your request for ${posName} is already with us.` });
  await q("INSERT INTO integration_requests (business_id, provider, pos_name, contact, note, by_name) VALUES ($1,$2,$3,$4,$5,$6)", [ctx.business.id, provider.key, posName, contact, note, ctx.user.name || ctx.user.email]);
  await audit(ctx, "integration.requested", posName);
  await sendEmail({ businessId: ctx.business.id, kind: "integration_request" }, process.env.SUPPORT_EMAIL || "support@zylax.com.my", `POS connection request: ${posName}`, {
    title: `${ctx.business.name} asked to connect ${posName}`,
    bodyHtml: `<p>Requested by ${escapeHtml(ctx.user.name || ctx.user.email)}.</p>${contact ? `<p>Contact at the POS: ${escapeHtml(contact)}</p>` : ""}${note ? `<p>${escapeHtml(note)}</p>` : ""}`,
  }).catch(() => {});
  back(HERE, { ok: `Thanks. Your request for ${posName} is with Zylax. We will tell you when it can be connected.` });
}
