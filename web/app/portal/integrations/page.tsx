import { Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { POS_PROVIDERS } from "@/lib/integrations";
import { portalCtx } from "@/lib/session";
import Link from "next/link";
import { requestIntegrationAction } from "./actions";

export const metadata = { title: "Integrations" };

export default async function Integrations({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner" });
  const asked = await q<any>("SELECT provider, pos_name, created_at FROM integration_requests WHERE business_id = $1 ORDER BY created_at DESC", [ctx.business.id]);
  const when = (d: string) => new Date(d).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      <PageHeader title="Integrations" sub="Connect BookItLah to the POS you already use at the counter." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid content-start gap-5">
          <Card title="Using another POS today" sub="No POS is connected yet. Until one is, this keeps every sale to one entry and every slot in one calendar.">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-800 dark:text-zinc-200">
              <li>A walk-in wants a court or a time slot: sell it here with <Link className="bk-link" href="/portal/bookings/new">Walk-in or phone booking</Link>. The slot comes off the calendar at once.</li>
              <li>Food, drinks and retail: sell them in your own POS as you do now.</li>
              <li>At closing, open <Link className="bk-link" href="/portal/closing">Cash closing</Link> and add the total for the day to your POS tally as one line.</li>
            </ol>
            <p className="bk-muted mt-3 text-xs">Want some courts or hours kept for walk-ins only? Set them in <Link className="bk-link" href="/portal/services">Services and courts</Link>.</p>
          </Card>
          <Card title="POS systems" sub="A POS shows as available only after its connection has been built and tested.">
            <ul className="grid gap-2">
              {POS_PROVIDERS.filter((x) => x.key !== "other").map((x) => {
                const mine = asked.find((a) => a.provider === x.key);
                return (
                  <li key={x.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-950 dark:text-white">{x.name} <Badge tone="zinc">Not available yet</Badge></p>
                      <p className="bk-muted mt-0.5 text-xs">{x.note}</p>
                    </div>
                    {mine ? <span className="bk-muted text-xs font-semibold">Requested on {when(mine.created_at)}</span> : (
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
