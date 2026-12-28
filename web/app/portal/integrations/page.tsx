import { Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { POS_PROVIDERS, posProvider } from "@/lib/integrations";
import { posItems, syncPos } from "@/lib/possync";
import { portalCtx } from "@/lib/session";
import Link from "next/link";
import { rm } from "@/lib/util";
import { connectPosAction, disconnectPosAction, pausePosAction, requestIntegrationAction, savePosSetupAction } from "./actions";

export const metadata = { title: "Integrations" };

export default async function Integrations({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner" });
  const asked = await q<any>("SELECT provider, pos_name, created_at FROM integration_requests WHERE business_id = $1 ORDER BY created_at DESC", [ctx.business.id]);
  const conn = await syncPos(ctx.business.id);
  const linked = conn?.status === "connected";
  const provider = conn ? posProvider(conn.provider) : null;
  const items = conn ? await posItems(ctx.business.id, conn.items) : [];
  const log = linked ? await q<any>("SELECT * FROM pos_orders WHERE business_id = $1 ORDER BY COALESCE(synced_at, created_at) DESC LIMIT 12", [ctx.business.id]) : [];
  const waiting = linked ? (await q<any>("SELECT count(*)::int AS n FROM pos_orders WHERE business_id = $1 AND state = 'queued'", [ctx.business.id]))[0].n : 0;
  const at = (d: string) => new Date(d).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const STATE: Record<string, [string, string]> = { queued: ["Waiting to send", "amber"], open: ["Sent, unpaid", "blue"], paid: ["Paid", "green"], void: ["Voided", "zinc"] };
  const when = (d: string) => new Date(d).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      <PageHeader title="Integrations" sub="Connect BookItLah to the POS you already use at the counter." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid content-start gap-5">
          {conn && !linked ? (
            <Card title={`Connect ${provider?.name}`} sub="Enter the details from your POS account, then test the connection.">
              <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"><strong>Demo connection.</strong> It shows how the link works with a simulated POS inside BookItLah. No real POS receives anything, and the key is not stored.</p>
              <form action={connectPosAction} className="grid gap-3 sm:grid-cols-2">
                <Field label="Store code" hint="Your outlet's code in the POS."><input name="store" required maxLength={40} defaultValue={`${ctx.business.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase().slice(0, 16)}-01`} className="bk-input" /></Field>
                <Field label="API key" hint="From your POS account settings."><input name="key" required minLength={8} maxLength={120} defaultValue="demo-key-0000-0000" className="bk-input" autoComplete="off" /></Field>
                <div className="sm:col-span-2"><Submit>Test and connect</Submit></div>
              </form>
            </Card>
          ) : null}
          {linked ? (
            <>
              <Card title={`${provider?.name}`} sub={`Store ${conn.store_code}. Connected ${at(conn.connected_at)}.`} actions={<Badge tone="amber">Demo</Badge>}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge tone={conn.paused ? "amber" : conn.offline ? "red" : "green"}>{conn.paused ? "Paused" : conn.offline ? "POS offline" : "Connected"}</Badge>
                  <span className="bk-muted">{conn.last_sync_at ? `Last sync ${at(conn.last_sync_at)}` : "Not synced yet"}{waiting ? `, ${waiting} waiting to send` : ""}</span>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-800 dark:text-zinc-200">
                  <li>A walk-in or online booking goes to the POS as an unpaid order, with the court, time and booking number.</li>
                  <li>Staff take payment in the POS as usual. The booking is then marked paid here.</li>
                  <li>A booking paid online arrives as paid under &ldquo;{conn.online_tender}&rdquo;, outside the cash count.</li>
                  <li>A group event is sent once, as one paid sale, when it has been paid in full.</li>
                  <li>A cancelled booking is voided in the POS. If the POS is offline, bookings carry on and are sent later, once each.</li>
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/portal/integrations/pos" target="_blank" className="bk-btn">Open the POS screen</Link>
                  <form action={pausePosAction}><input type="hidden" name="to" value={conn.paused ? "0" : "1"} /><Submit className="bk-btn-ghost">{conn.paused ? "Resume" : "Pause"}</Submit></form>
                  <form action={disconnectPosAction}><Submit className="bk-btn-ghost" confirm="Disconnect and clear the POS orders from this connection?">Disconnect</Submit></form>
                </div>
                <p className="bk-muted mt-3 text-xs">Demo connection: the POS screen is a simulated till inside BookItLah. No real POS is connected yet.</p>
              </Card>
              <Card title="Sync log" sub="The latest records sent to the POS.">
                {log.length ? (
                  <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                    {log.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-950 dark:text-white">{r.ref} <span className="font-normal text-zinc-700 dark:text-zinc-300">{r.title}</span></p>
                          <p className="bk-muted text-xs">{[r.detail, r.pos_no ? `POS order ${r.pos_no}` : "", r.tender].filter(Boolean).join(" · ")}</p>
                        </div>
                        <div className="flex items-center gap-2"><span className="font-semibold">{rm(r.amount_cents)}</span><Badge tone={STATE[r.state]?.[1] ?? "zinc"}>{STATE[r.state]?.[0] ?? r.state}</Badge></div>
                      </li>
                    ))}
                  </ul>
                ) : <p className="bk-muted text-sm">Nothing sent yet. Make a booking and it will show here.</p>}
              </Card>
              <Card title="Match your services to POS items" sub="Each booking is sent under the POS item you choose here.">
                <form action={savePosSetupAction} className="space-y-3">
                  <div className="grid gap-2">
                    {items.map((i) => (
                      <label key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 font-semibold text-zinc-950 dark:text-white">{i.name}</span>
                        <input name={`item_${i.id}`} defaultValue={i.code} maxLength={20} className="bk-input w-36" aria-label={`POS item code for ${i.name}`} />
                      </label>
                    ))}
                  </div>
                  <Field label="Payment type for bookings paid online" hint="Kept out of the cash drawer count in the POS."><input name="tender" defaultValue={conn.online_tender} maxLength={40} className="bk-input" /></Field>
                  <Submit className="bk-btn-ghost">Save matching</Submit>
                </form>
              </Card>
            </>
          ) : (
          <Card title="Using another POS today" sub="No POS is connected yet. Until one is, this keeps every sale to one entry and every slot in one calendar.">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-800 dark:text-zinc-200">
              <li>A walk-in wants a court or a time slot: sell it here with <Link className="bk-link" href="/portal/bookings/new">Walk-in or phone booking</Link>. The slot comes off the calendar at once.</li>
              <li>Food, drinks and retail: sell them in your own POS as you do now.</li>
              <li>At closing, open <Link className="bk-link" href="/portal/closing">Cash closing</Link> and add the total for the day to your POS tally as one line.</li>
            </ol>
            <p className="bk-muted mt-3 text-xs">Want some courts or hours kept for walk-ins only? Set them in <Link className="bk-link" href="/portal/services">Services and courts</Link>.</p>
          </Card>
          )}
          <Card title="POS systems" sub="A POS shows as available only after its connection has been built and tested.">
            <ul className="grid gap-2">
              {POS_PROVIDERS.filter((x) => x.key !== "other").map((x) => {
                const mine = asked.find((a) => a.provider === x.key);
                return (
                  <li key={x.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-950 dark:text-white">{x.name} {conn?.provider === x.key ? <Badge tone="amber">{linked ? "Demo connected" : "Demo"}</Badge> : <Badge tone="zinc">Not available yet</Badge>}</p>
                      <p className="bk-muted mt-0.5 text-xs">{x.note}</p>
                    </div>
                    {conn?.provider === x.key ? null : mine ? <span className="bk-muted text-xs font-semibold">Requested on {when(mine.created_at)}</span> : (
                      <form action={requestIntegrationAction}><input type="hidden" name="provider" value={x.key} /><Submit className="bk-btn-ghost bk-btn-sm">Request</Submit></form>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <div className="grid content-start gap-5">
          <Card title="Request a POS" sub="Tell us what you use. Requests decide which connection is built first.">
            <form action={requestIntegrationAction} className="space-y-3">
              <Field label="POS"><select name="provider" defaultValue="other" className="bk-input">{POS_PROVIDERS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></Field>
              <Field label="POS name" hint="Only needed for another POS."><input name="pos_name" maxLength={80} className="bk-input" /></Field>
              <Field label="Your contact at the POS company" hint="A name, phone number or email, if you have one."><input name="contact" maxLength={120} className="bk-input" /></Field>
              <Field label="Anything we should know"><textarea name="note" rows={3} maxLength={500} className="bk-input" /></Field>
              <Submit>Send request</Submit>
            </form>
          </Card>
          {asked.length ? (
            <Card title="Your requests">
              <ul className="space-y-2 text-sm">{asked.map((a, i) => <li key={i} className="flex justify-between gap-3"><span className="font-semibold">{a.pos_name}</span><span className="bk-muted">{when(a.created_at)}</span></li>)}</ul>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
