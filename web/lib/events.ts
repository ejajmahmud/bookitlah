import { q } from "@/lib/db";
import { hmacHex } from "@/lib/util";
import { lookup } from "node:dns/promises";
import net from "node:net";

function isPrivateAddress(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:");
}

/** A webhook address is usable only if it is https and every address it resolves to is public. */
export async function safeWebhookUrl(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host)) return !isPrivateAddress(host);
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return false;
    const found = await lookup(host, { all: true });
    return found.length > 0 && found.every((f) => !isPrivateAddress(f.address));
  } catch {
    return false;
  }
}

/** Queue an event for every active webhook endpoint of the business (Multi-branch plan). */
export async function emit(businessId: string, event: string, payload: Record<string, unknown>) {
  const endpoints = await q<{ id: string }>(
    `SELECT w.id FROM webhook_endpoints w JOIN businesses b ON b.id = w.business_id
     WHERE w.business_id = $1 AND w.active AND b.plan = 'multi'`,
    [businessId]
  ).catch(() => []);
  for (const e of endpoints) {
    await q("INSERT INTO webhook_deliveries (endpoint_id, event, payload) VALUES ($1, $2, $3)", [e.id, event, JSON.stringify(payload)]).catch(() => {});
  }
}

/** Deliver queued webhooks, signed with the endpoint secret. Retries with a growing delay, up to 6 times. */
export async function deliverWebhooks(limit = 25) {
  const due = await q<any>(
    `SELECT d.*, w.url, w.secret FROM webhook_deliveries d JOIN webhook_endpoints w ON w.id = d.endpoint_id
     WHERE d.status = 0 AND d.attempts < 6 AND d.next_try_at <= now() AND w.active ORDER BY d.created_at LIMIT $1`,
    [limit]
  );
  for (const d of due) {
    const body = JSON.stringify({ id: d.id, event: d.event, created_at: d.created_at, data: d.payload });
    let status = 0;
    try {
      // Checked again at send time, because a name can be pointed somewhere else after it was saved.
      if (!(await safeWebhookUrl(d.url))) throw new Error("blocked address");
      const res = await fetch(d.url, {
        redirect: "manual",
        method: "POST",
        headers: { "Content-Type": "application/json", "X-BookItLah-Event": d.event, "X-BookItLah-Signature": hmacHex(d.secret, body) },
        body,
        signal: AbortSignal.timeout(8000),
      });
      status = res.status;
    } catch {
      status = 0;
    }
    const ok = status >= 200 && status < 300;
    await q("UPDATE webhook_deliveries SET status = $2, attempts = attempts + 1, next_try_at = now() + (interval '1 minute' * power(4, attempts)) WHERE id = $1", [
      d.id,
      ok ? status : 0,
    ]);
  }
  return due.length;
}
