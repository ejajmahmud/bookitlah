import { CopyButton, Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { mailConfigured, whatsappConfigured } from "@/lib/notify";
import { hasFeature } from "@/lib/plans";
import { atLeast, portalCtx } from "@/lib/session";
import { saveOwnerPhoneAction } from "../biz-actions";

export const metadata = { title: "WhatsApp" };

export default async function WhatsApp({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager", feature: "whatsapp" });
  const log = await q<any>("SELECT * FROM messages WHERE business_id = $1 ORDER BY created_at DESC LIMIT 60", [ctx.business.id]);
  const wa = whatsappConfigured();
  const number = (process.env.WHATSAPP_DISPLAY_NUMBER ?? "").replace(/[^0-9]/g, "");
  const link = number ? `https://wa.me/${number}?text=${encodeURIComponent(`BOOK ${ctx.outlet.slug}`)}` : "";
  return (
    <>
      <PageHeader title="WhatsApp" sub="Customers book by chat and get reminders. You run the day from your own phone." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Connection" actions={wa ? <Badge tone="green">Connected</Badge> : <Badge tone="amber">Not connected yet</Badge>}>
          {wa ? (
            <>
              <p className="text-sm text-zinc-700 dark:text-zinc-300">Confirmations, reminders 3 hours before each slot, cancellations and review requests go out on WhatsApp, with email as the fallback.</p>
              {link ? <div className="mt-3"><p className="bk-label">Chat-to-book link for this outlet</p><p className="break-all rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">{link}</p><div className="mt-2"><CopyButton text={link} label="Copy link" /></div></div> : null}
            </>
          ) : (
            <p className="text-sm text-zinc-700 dark:text-zinc-300">The BookItLah WhatsApp number is being activated with Meta. Until then your customers get the same confirmations and reminders {mailConfigured() ? "by email" : "once email is connected"}, and nothing is lost. Zylax will tell you when chat booking is live.</p>
          )}
          <ul className="bk-muted mt-4 list-disc space-y-1 pl-5 text-xs">
            <li>Customers send BOOK and your venue name, then pick a service, day and time.</li>
            <li>MY lists their bookings. CANCEL and the code cancels one inside your cancellation window.</li>
            <li>STOP opts them out of offers.</li>
          </ul>
        </Card>
        <Card title="Boss on WhatsApp" sub="Message the BookItLah number from your own phone to run the business by chat.">
          {hasFeature(ctx.business, "boss_whatsapp") && atLeast(ctx, "owner") ? (
            <form action={saveOwnerPhoneAction} className="flex items-end gap-2">
              <Field label="Owner's mobile number" className="flex-1"><input name="phone" type="tel" className="bk-input" defaultValue={ctx.business.wa_owner_phone ? `+${ctx.business.wa_owner_phone}` : ""} placeholder="012-345 6789" /></Field>
              <Submit>Save</Submit>
            </form>
          ) : <p className="bk-muted text-sm">Only the owner can set the owner number.</p>}
          <ul className="mt-4 space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
            <li><strong>BRIEF</strong>: today and yesterday in numbers. Also sent to you at 9am.</li>
            <li><strong>BOOKINGS</strong>: today's list.</li>
            <li><strong>BLOCK Court 1 20:00-22:00 tomorrow</strong>: block a slot.</li>
            <li><strong>FILL</strong> and your offer: send it to recent customers.</li>
            <li>Or ask a question in plain words.</li>
          </ul>
        </Card>
      </div>
      <Card title="Message log" sub="The last 60 messages, email and WhatsApp." className="mt-5">
        {log.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>When</th><th>Channel</th><th>To or from</th><th>Type</th><th>Message</th><th>Status</th></tr></thead><tbody>
            {log.map((m) => <tr key={m.id}><td className="whitespace-nowrap">{new Date(m.created_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short", timeStyle: "short" })}</td><td className="capitalize">{m.channel} {m.direction === "in" ? "in" : "out"}</td><td>{m.recipient}</td><td>{m.kind}</td><td className="max-w-md truncate">{m.body}</td><td><StatusBadge status={m.status === "sent" || m.status === "received" ? "paid" : m.status === "failed" ? "failed" : "pending"} /></td></tr>)}
          </tbody></table></TableWrap>
        ) : <p className="bk-muted text-sm">No messages yet.</p>}
      </Card>
    </>
  );
}
