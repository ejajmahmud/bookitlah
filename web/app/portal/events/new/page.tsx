import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { EVENT_ADVANCE_DAYS, EVENT_KINDS, MAX_EXTRAS } from "@/lib/groupevents";
import { portalCtx } from "@/lib/session";
import { addDays, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { createEventAction } from "../actions";

export const metadata = { title: "New event" };

const ROWS = [0, 1, 2, 3, 4, 5];

export default async function NewEvent({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const services = await q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]);
  const today = myNow().date;
  const last = addDays(today, EVENT_ADVANCE_DAYS);
  const label = (s: any) => `${s.name} · ${s.duration_min} min · ${rm(s.price_cents)}${s.per_person ? ` per person (${s.min_pax} to ${s.max_pax})` : ""}`;
  return (
    <>
      <PageHeader title="New event" sub={`${ctx.outlet.name}. Book every session of a group in one go, up to ${EVENT_ADVANCE_DAYS} days ahead.`}>
        <Link href="/portal/events" className="bk-btn-ghost">Back</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <form action={createEventAction} className="grid gap-5">
        <Card title="The event">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type"><select name="kind" defaultValue="corporate" className="bk-input">{EVENT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></Field>
            <Field label="Event name" hint="Shown on the invoice."><input name="title" required maxLength={120} className="bk-input" placeholder="Acme annual team day" /></Field>
            <Field label="Company or group" hint="Optional."><input name="company" maxLength={120} className="bk-input" /></Field>
            <Field label="People expected"><input name="pax" type="number" min={1} max={100000} required defaultValue={10} className="bk-input" /></Field>
            <Field label="Contact person"><input name="name" required maxLength={120} className="bk-input" /></Field>
            <Field label="Mobile number"><input name="phone" inputMode="tel" maxLength={30} className="bk-input" /></Field>
            <Field label="Email" hint="The invoice is sent here."><input name="email" type="email" maxLength={160} className="bk-input" /></Field>
            <Field label="Notes" hint="For your team. Not shown to the customer."><input name="notes" maxLength={1000} className="bk-input" /></Field>
          </div>
        </Card>
        <Card title="Sessions" sub="One row for each time slot. Leave unused rows empty. The slots are reserved on the calendar when the deposit is paid.">
          <div className="grid gap-4">
            {ROWS.map((i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-zinc-200 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))] dark:border-zinc-800">
                <Field label={`Session ${i + 1}`}><select name={`s_service_${i}`} defaultValue="" required={i === 0} className="bk-input"><option value="">{i === 0 ? "Choose a service" : "Not used"}</option>{services.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}</select></Field>
                <Field label="Date"><input name={`s_date_${i}`} type="date" min={today} max={last} required={i === 0} className="bk-input" /></Field>
                <Field label="Start time"><input name={`s_time_${i}`} type="time" step={900} required={i === 0} className="bk-input" /></Field>
                <Field label="People" hint="Per-person services."><input name={`s_pax_${i}`} type="number" min={1} max={999} className="bk-input" /></Field>
                <Field label="Courts or rooms" hint="At the same time."><input name={`s_units_${i}`} type="number" min={1} max={20} defaultValue={1} className="bk-input" /></Field>
                <Field label="Special price (RM)" hint="Per person, or per court. Empty = list price."><input name={`s_price_${i}`} inputMode="decimal" className="bk-input" placeholder="List price" /></Field>
              </div>
            ))}
          </div>
          <p className="bk-muted mt-3 text-xs">Leave the special price empty to charge the list price. If you type one, it is the price for each person on a per-person service (so 10 people at RM25 is RM250), and the price of one court or room on any other service. Every session is checked now: if one is not free, nothing is saved and you are told which one.</p>
        </Card>
        <Card title="Extra charges" sub="Food, decorations, a private room or anything else to add to the invoice. Optional.">
          <div className="grid gap-2">
            {Array.from({ length: MAX_EXTRAS }, (_, i) => i).slice(0, 4).map((i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <input name={`x_name_${i}`} maxLength={120} className="bk-input" placeholder="Item" aria-label={`Extra charge ${i + 1}`} />
                <input name={`x_qty_${i}`} type="number" min={1} max={999} defaultValue={1} className="bk-input" aria-label={`Quantity for extra charge ${i + 1}`} />
                <input name={`x_price_${i}`} inputMode="decimal" className="bk-input" placeholder="Price each (RM)" aria-label={`Price for extra charge ${i + 1}`} />
              </div>
            ))}
          </div>
        </Card>
        <Card title="Deposit" sub="What the customer pays to reserve the slots. The rest is the balance, due by the event date. With no deposit, the slots are reserved straight away.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Deposit"><select name="deposit_type" defaultValue="percent" className="bk-input"><option value="percent">A percentage of the total</option><option value="fixed">A fixed amount (RM)</option><option value="none">No deposit</option></select></Field>
            <Field label="Percent or amount" hint="For example 50 for 50%, or 300 for RM300."><input name="deposit_value" inputMode="decimal" defaultValue="50" className="bk-input" /></Field>
          </div>
        </Card>
        <div className="flex flex-wrap gap-2">
          <button name="go" value="invoice" className="bk-btn">Save and issue invoice now</button>
          <button name="go" value="save" className="bk-btn-ghost">Save without an invoice</button>
        </div>
      </form>
    </>
  );
}
