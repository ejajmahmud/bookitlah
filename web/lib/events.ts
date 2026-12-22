import { q } from "@/lib/db";
import { hmacHex } from "@/lib/util";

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
      const res = await fetch(d.url, {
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
