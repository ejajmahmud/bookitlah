"use server";

import { q, q1 } from "@/lib/db";
import { back, str } from "@/lib/form";
import { posProvider } from "@/lib/integrations";
import { sendEmail } from "@/lib/notify";
import { audit, portalCtx } from "@/lib/session";
import { PosSyncError, posConnection, posItems, posTakePayment, syncPos } from "@/lib/possync";
import { escapeHtml, rm } from "@/lib/util";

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

const TILL = "/portal/integrations/pos";

async function demoConn(businessId: string) {
  const c = await posConnection(businessId);
  if (!c || !c.demo) back(HERE, { err: "No POS connection is set up for this business." });
  return c;
}

/** Connect the demo POS. The key is checked for shape only and is not stored: no outside POS is called. */
export async function connectPosAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const c = await demoConn(ctx.business.id);
  const store = str(fd, "store", 40);
  const key = str(fd, "key", 120);
  if (!store || key.length < 8) back(HERE, { err: "Connection failed: enter the store code and an API key of at least 8 characters." });
  await q("UPDATE pos_connections SET status = 'connected', store_code = $2, paused = false, offline = false, connected_at = now(), last_sync_at = NULL WHERE business_id = $1", [ctx.business.id, store]);
  await audit(ctx, "pos.connected", `${posProvider(c.provider)?.name ?? c.provider} (demo)`);
  await syncPos(ctx.business.id);
  back(HERE, { ok: "Connected. Today's and upcoming bookings were sent to the POS." });
}

export async function disconnectPosAction() {
  const ctx = await portalCtx({ minRole: "owner" });
  await demoConn(ctx.business.id);
  await q("DELETE FROM pos_orders WHERE business_id = $1", [ctx.business.id]);
  await q("UPDATE pos_connections SET status = 'ready', store_code = '', paused = false, offline = false, connected_at = NULL, last_sync_at = NULL WHERE business_id = $1", [ctx.business.id]);
  await audit(ctx, "pos.disconnected");
  back(HERE, { ok: "Disconnected. The POS orders from this connection were cleared." });
}

export async function pausePosAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  await demoConn(ctx.business.id);
  const to = str(fd, "to") === "1";
  await q("UPDATE pos_connections SET paused = $2 WHERE business_id = $1", [ctx.business.id, to]);
  await audit(ctx, to ? "pos.paused" : "pos.resumed");
  if (!to) await syncPos(ctx.business.id);
  back(HERE, { ok: to ? "Paused. Nothing is sent to the POS until you resume." : "Resumed. Everything that was waiting has been sent." });
}

/** Match each service to its POS item, and name the payment type used for bookings paid online. */
export async function savePosSetupAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  const c = await demoConn(ctx.business.id);
  const items: Record<string, string> = {};
  for (const i of await posItems(ctx.business.id, c.items)) {
    const v = str(fd, `item_${i.id}`, 20).toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (v) items[i.id] = v;
  }
  const tender = str(fd, "tender", 40) || "BookItLah Online";
  await q("UPDATE pos_connections SET items = $2, online_tender = $3 WHERE business_id = $1", [ctx.business.id, JSON.stringify(items), tender]);
  await audit(ctx, "pos.setup_saved");
  back(HERE, { ok: "Item matching saved." });
}

/** Till screen: pretend the POS lost its connection, to show that bookings carry on and send later. */
export async function offlinePosAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  await demoConn(ctx.business.id);
  const to = str(fd, "to") === "1";
  await q("UPDATE pos_connections SET offline = $2 WHERE business_id = $1", [ctx.business.id, to]);
  if (!to) await syncPos(ctx.business.id);
  back(TILL, { ok: to ? "POS is offline. New bookings wait in BookItLah." : "POS is back online. Waiting records were sent, each one once." });
}

export async function takePosPaymentAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "owner" });
  await demoConn(ctx.business.id);
  let done;
  try {
    done = await posTakePayment(ctx.business.id, str(fd, "id", 60), str(fd, "tender", 20));
  } catch (e) {
    if (e instanceof PosSyncError) back(TILL, { err: e.message });
    throw e;
  }
  await audit(ctx, "pos.payment", `${done.ref} ${rm(done.paidCents)}`);
  back(TILL, { ok: `${rm(done.paidCents)} paid for ${done.ref}. BookItLah is updated.` });
}
