import { industryOf } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { fmtDate, fmtTime, hhmm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";
import { moveBookingAction } from "../../ops-actions";

export const metadata = { title: "Move booking" };

export default async function MoveBooking({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const b = await q1<any>(
    `SELECT b.*, r.name AS resource_name, c.name AS customer_name FROM bookings b JOIN resources r ON r.id = b.resource_id LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.id = $1 AND b.outlet_id = $2 AND b.status IN ('pending','confirmed')`,
    [p.id ?? "", ctx.outlet.id]
  );
  if (!b) redirect("/portal/bookings?err=" + encodeURIComponent("That booking cannot be moved."));
  const resources = await q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]);
  return (
    <>
      <PageHeader title={`Move booking ${b.code}`} sub={`${b.customer_name ?? "Guest"} · ${b.service_name} · now ${fmtDate(b.date)} at ${fmtTime(b.start_min)}, ${b.resource_name}`}>
        <Link href={`/portal/bookings?date=${b.date}`} className="bk-btn-ghost">Back</Link>
      </PageHeader>
      <Notice err={p.err} />
      <Card className="max-w-2xl" sub="The price and any payment stay the same. The customer is told about the new time.">
        <form action={moveBookingAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={b.id} />
          <Field label="New date"><input type="date" name="date" required defaultValue={b.date} className="bk-input" /></Field>
          <Field label="New start time" hint={`Keeps the same length, ${b.end_min - b.start_min} minutes.`}><input type="time" name="time" required step={900} defaultValue={hhmm(b.start_min)} className="bk-input" /></Field>
          <Field label={industryOf(ctx.outlet).unit} className="sm:col-span-2"><select name="resource" defaultValue="" className="bk-input"><option value="">Same one if free, otherwise the first free</option>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          <div className="sm:col-span-2"><Submit>Move booking</Submit></div>
        </form>
      </Card>
    </>
  );
}
