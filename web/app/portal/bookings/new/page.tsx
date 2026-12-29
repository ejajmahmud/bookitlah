import { industryOf } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { posConnection } from "@/lib/possync";
import { atLeast, portalCtx } from "@/lib/session";
import { isDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { saveBookingAction } from "../../recurring-actions";

export const metadata = { title: "Walk-in or phone booking" };

export default async function NewBooking({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const pos = await posConnection(ctx.business.id);
  const posLinked = pos?.status === "connected" && !pos.paused;
  const [services, resources, members] = await Promise.all([
    q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT id, name FROM members WHERE business_id = $1 AND active ORDER BY name", [ctx.business.id]),
  ]);
  return (
    <>
      <PageHeader title={`Walk-in or phone ${industryOf(ctx.outlet).booking.toLowerCase()}`} sub="Pick the slot once. It comes off the calendar as soon as you save, so nobody can book it online."><Link href="/portal/bookings" className="bk-btn-ghost">Back</Link></PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card className="max-w-3xl">
        <form action={saveBookingAction} className="grid gap-4 sm:grid-cols-2">
          <Field label="Service" className="sm:col-span-2"><select name="service" required className="bk-input">{services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min} min · {rm(s.price_cents)}</option>)}</select></Field>
          <Field label="Date"><input type="date" name="date" required defaultValue={isDate(p.date) ? p.date : myNow().date} className="bk-input" /></Field>
          <Field label="Start time"><input type="time" name="time" required step={900} defaultValue={p.time ?? ""} className="bk-input" /></Field>
          <Field label="Repeat weekly" hint="Same day and time each week. A week that is full or closed is skipped and listed after you save. Bookings open 60 days ahead."><select name="repeat" defaultValue={p.repeat ?? "0"} className="bk-input"><option value="0">No repeat</option>{[2, 4, 6, 8].map((w) => <option key={w} value={w}>Every week for {w} weeks</option>)}</select></Field>
          <Field label={industryOf(ctx.outlet).unit}><select name="resource" defaultValue={p.resource ?? ""} className="bk-input"><option value="">First one free</option>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}{r.online === false ? " (walk-in only)" : ""}</option>)}</select></Field>
          <Field label="Staff member" hint="Who serves this customer."><select name="member" className="bk-input"><option value="">Not assigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Payment" hint="Choose a method to take payment now and print a receipt." className="sm:col-span-2"><select name="pay" required defaultValue={posLinked ? "later" : ""} className="bk-input"><option value="" disabled>Choose one</option><option value="cash">Paid now: cash</option><option value="duitnow_qr">Paid now: DuitNow QR</option><option value="card">Paid now: card terminal</option><option value="bank_transfer">Paid now: bank transfer</option><option value="later">{posLinked ? "Pay at the POS (sent as an open order)" : "Pay later (save unpaid)"}</option></select></Field>
          <Field label="Customer name" hint="Leave empty for a walk-in."><input name="name" maxLength={80} className="bk-input" placeholder="Walk-in" /></Field>
          <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" placeholder="012-345 6789" /></Field>
          <Field label="Email" hint="The ticket and invoice are sent here."><input name="email" type="email" className="bk-input" /></Field>
          {services.some((x: any) => x.per_person || x.max_pax > 1) ? <Field label="Number of people" hint="For services that take a group."><input name="pax" type="number" min={1} max={100} className="bk-input" /></Field> : null}
          {atLeast(ctx, "manager") ? <Field label="Price override (RM)" hint="Leave empty to use the normal price."><input name="price" inputMode="decimal" className="bk-input" /></Field> : null}
          <Field label="Notes" className="sm:col-span-2"><input name="notes" maxLength={300} className="bk-input" /></Field>
          <div className="sm:col-span-2"><Submit>Save booking</Submit><p className="bk-muted mt-2 text-xs">Counter bookings carry no BookItLah commission.</p></div>
        </form>
      </Card>
    </>
  );
}
