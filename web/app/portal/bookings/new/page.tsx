import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import { isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { saveBookingAction } from "../../recurring-actions";

export const metadata = { title: "New booking" };

export default async function NewBooking({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const [services, resources, members] = await Promise.all([
    q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT id, name FROM members WHERE business_id = $1 AND active ORDER BY name", [ctx.business.id]),
  ]);
  return (
    <>
      <PageHeader title="New booking" sub="For walk-ins and phone bookings. The slot locks as soon as you save."><Link href="/portal/bookings" className="bk-btn-ghost">Back</Link></PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card className="max-w-3xl">
        <form action={saveBookingAction} className="grid gap-4 sm:grid-cols-2">
          <Field label="Service" className="sm:col-span-2"><select name="service" required className="bk-input">{services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min} min · {rm(s.price_cents)}</option>)}</select></Field>
          <Field label="Date"><input type="date" name="date" required defaultValue={isDate(p.date) ? p.date : myNow().date} className="bk-input" /></Field>
          <Field label="Start time"><input type="time" name="time" required step={900} defaultValue={p.time ?? ""} className="bk-input" /></Field>
          <Field label="Repeat weekly" hint="Same day and time each week. A week that is full or closed is skipped and listed after you save. Bookings open 60 days ahead."><select name="repeat" defaultValue={p.repeat ?? "0"} className="bk-input"><option value="0">No repeat</option>{[2, 4, 6, 8].map((w) => <option key={w} value={w}>Every week for {w} weeks</option>)}</select></Field>
          <Field label="Court, chair or station"><select name="resource" defaultValue={p.resource ?? ""} className="bk-input"><option value="">First one free</option>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          <Field label="Staff member" hint="Who serves this customer."><select name="member" className="bk-input"><option value="">Not assigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Customer name"><input name="name" required minLength={2} maxLength={80} className="bk-input" /></Field>
          <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" placeholder="012-345 6789" /></Field>
          <Field label="Email" hint="The ticket and invoice are sent here."><input name="email" type="email" className="bk-input" /></Field>
          {services.some((x: any) => x.per_person) ? <Field label="Number of people" hint="For services priced per person."><input name="pax" type="number" min={1} max={100} className="bk-input" /></Field> : null}
          {atLeast(ctx, "manager") ? <Field label="Price override (RM)" hint="Leave empty to use the normal price."><input name="price" inputMode="decimal" className="bk-input" /></Field> : null}
          <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={300} className="bk-input" /></Field>
          <div className="sm:col-span-2"><Submit>Save booking</Submit></div>
        </form>
      </Card>
    </>
  );
}
