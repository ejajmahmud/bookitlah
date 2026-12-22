import { CopyButton, Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { appUrl } from "@/lib/util";
import { cookies } from "next/headers";
import { addWebhookAction, createKeyAction, removeWebhookAction, revokeKeyAction } from "../biz-actions";

export const metadata = { title: "API and webhooks" };

export default async function Developers({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner", feature: "api" });
  const fresh = (await cookies()).get("bkl_newkey")?.value;
  const [keys, hooks, deliveries] = await Promise.all([
    q<any>("SELECT * FROM api_keys WHERE business_id = $1 ORDER BY created_at DESC", [ctx.business.id]),
    q<any>("SELECT * FROM webhook_endpoints WHERE business_id = $1 ORDER BY created_at DESC", [ctx.business.id]),
    q<any>("SELECT d.event, d.status, d.attempts, d.created_at, w.url FROM webhook_deliveries d JOIN webhook_endpoints w ON w.id = d.endpoint_id WHERE w.business_id = $1 ORDER BY d.created_at DESC LIMIT 20", [ctx.business.id]),
  ]);
  const base = `${appUrl()}/api/v1`;
  return (
    <>
      <PageHeader title="API and webhooks" sub="Connect BookItLah to your other systems. Scope and service levels are as agreed in your quote." />
      <Notice ok={p.ok} err={p.err} />
      {fresh ? (
        <div className="mb-5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Your new API key. Copy it now: it is shown only this once.</p>
          <p className="mt-2 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-zinc-900">{fresh}</p>
          <div className="mt-2"><CopyButton text={fresh} label="Copy key" /></div>
        </div>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="API keys">
          {keys.length ? <TableWrap><table className="bk-table"><thead><tr><th>Name</th><th>Key</th><th>Last used</th><th><span className="sr-only">Revoke</span></th></tr></thead><tbody>
            {keys.map((k) => <tr key={k.id}><td className="font-semibold">{k.name}</td><td className="font-mono text-xs">{k.prefix}...</td><td>{k.last_used_at ? new Date(k.last_used_at).toLocaleDateString("en-MY") : "Never"}</td><td><form action={revokeKeyAction}><input type="hidden" name="id" value={k.id} /><Submit className="bk-btn-danger" confirm="Revoke this key? Systems using it stop working at once.">Revoke</Submit></form></td></tr>)}
          </tbody></table></TableWrap> : <p className="bk-muted text-sm">No keys yet.</p>}
          <form action={createKeyAction} className="mt-4 flex items-end gap-2"><Field label="Name for a new key" className="flex-1"><input name="name" className="bk-input" placeholder="Accounting system" /></Field><Submit>Create key</Submit></form>
        </Card>
        <Card title="Webhooks" sub="We POST JSON to your address for booking.confirmed, booking.cancelled and booking.no_show.">
          {hooks.length ? <ul className="mb-4 space-y-3 text-sm">{hooks.map((h) => <li key={h.id}><div className="flex items-center justify-between gap-3"><span className="break-all font-semibold">{h.url}</span><form action={removeWebhookAction}><input type="hidden" name="id" value={h.id} /><Submit className="bk-btn-danger">Remove</Submit></form></div><p className="bk-muted mt-1 break-all font-mono text-xs">Signing secret: {h.secret}</p></li>)}</ul> : <p className="bk-muted mb-4 text-sm">No webhooks yet.</p>}
          <form action={addWebhookAction} className="flex items-end gap-2"><Field label="Your https address" className="flex-1"><input name="url" type="url" required className="bk-input" placeholder="https://example.com/hooks/bookitlah" /></Field><Submit>Add</Submit></form>
          <p className="bk-muted mt-3 text-xs">Each call carries X-BookItLah-Signature: the HMAC-SHA256 of the raw body, keyed with the signing secret. Failed calls are retried up to 6 times.</p>
        </Card>
        <Card title="Reference" className="xl:col-span-2">
          <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 text-xs leading-relaxed text-zinc-100">{`Authorization: Bearer <your API key>      Limit: 120 requests a minute

GET  ${base}/bookings?date=YYYY-MM-DD
GET  ${base}/availability?outlet=${ctx.outlet.slug}&service=<service id>&date=YYYY-MM-DD
POST ${base}/bookings
     { "outlet": "${ctx.outlet.slug}", "service": "<service id>", "date": "YYYY-MM-DD",
       "start_min": 1200, "customer": { "name": "Ali", "phone": "0123456789", "email": "ali@example.com" } }

Times are minutes from midnight, Malaysia time. Money is in sen.
A taken slot returns 409 with { "error": "SLOT_TAKEN" }.`}</pre>
        </Card>
      </div>
      {deliveries.length ? (
        <Card title="Recent webhook deliveries" className="mt-5">
          <TableWrap><table className="bk-table"><thead><tr><th>When</th><th>Event</th><th>Address</th><th>Result</th><th>Attempts</th></tr></thead><tbody>
            {deliveries.map((d, i) => <tr key={i}><td>{new Date(d.created_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "short" })}</td><td>{d.event}</td><td className="max-w-xs truncate">{d.url}</td><td>{d.status ? `HTTP ${d.status}` : d.attempts >= 6 ? "Gave up" : "Waiting"}</td><td>{d.attempts}</td></tr>)}
          </tbody></table></TableWrap>
        </Card>
      ) : null}
    </>
  );
}
