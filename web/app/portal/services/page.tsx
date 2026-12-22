import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { hhmm, rm } from "@/lib/util";
import Link from "next/link";
import { archiveAction, saveAddonAction, saveHoursAction, saveResourceAction, saveServiceAction } from "../manage-actions";

export const metadata = { title: "Services and courts" };

const DAYS = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]] as const;
const KINDS = [["court", "Court"], ["chair", "Chair"], ["station", "Station"], ["room", "Room"], ["staff", "Staff member"]] as const;

function Remove({ table, id, name }: { table: string; id: string; name: string }) {
  return (
    <form action={archiveAction}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value="/portal/services" /><Submit className="bk-btn-danger" confirm={`Remove ${name}? Existing bookings are kept.`}>Remove</Submit></form>
  );
}

export default async function Services({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const [services, resources, addons] = await Promise.all([
    q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM addons WHERE outlet_id = $1 AND active ORDER BY name", [ctx.outlet.id]),
  ]);
  const es = p.service ? services.find((s) => s.id === p.service) : null;
  const er = p.resource ? resources.find((r) => r.id === p.resource) : null;
  const hours = (ctx.outlet.open_hours ?? {}) as Record<string, [number, number][]>;
  return (
    <>
      <PageHeader title="Services and courts" sub="What customers can book, where, and when you are open." />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Services" sub="Each service has a length and a base price.">
          <TableWrap><table className="bk-table"><thead><tr><th>Service</th><th>Length</th><th>Price</th><th>Uses</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {services.map((s) => <tr key={s.id}><td className="font-semibold">{s.name}</td><td>{s.duration_min} min</td><td>{rm(s.price_cents)}</td><td>{s.resource_kind || "Any"}</td><td><div className="flex justify-end gap-2"><Link className="bk-link text-xs" href={`/portal/services?service=${s.id}`}>Edit</Link><Remove table="services" id={s.id} name={s.name} /></div></td></tr>)}
          </tbody></table></TableWrap>
          <form action={saveServiceAction} className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-4 dark:border-zinc-800" key={es?.id ?? "new-s"}>
            {es ? <input type="hidden" name="id" value={es.id} /> : null}
            <Field label={es ? "Edit service" : "New service"} className="sm:col-span-2"><input name="name" required className="bk-input" defaultValue={es?.name ?? ""} placeholder="Court hire, 1 hour" /></Field>
            <Field label="Minutes"><input name="duration" type="number" min={15} step={15} required className="bk-input" defaultValue={es?.duration_min ?? 60} /></Field>
            <Field label="Price (RM)"><input name="price" inputMode="decimal" required className="bk-input" defaultValue={es ? (es.price_cents / 100).toFixed(2) : ""} /></Field>
            <Field label="Can be booked on" className="sm:col-span-2"><select name="kind" className="bk-input" defaultValue={es?.resource_kind ?? ""}><option value="">Any court, chair or station</option>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}s only</option>)}</select></Field>
            <Field label="Order"><input name="sort" type="number" className="bk-input" defaultValue={es?.sort ?? services.length} /></Field>
            <div className="flex items-end gap-2"><Submit>Save</Submit>{es ? <Link href="/portal/services" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
        <Card title="Courts, chairs and stations" sub="Each one can hold one booking at a time.">
          <TableWrap><table className="bk-table"><thead><tr><th>Name</th><th>Type</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {resources.map((r) => <tr key={r.id}><td className="font-semibold">{r.name}</td><td className="capitalize">{r.kind}</td><td><div className="flex justify-end gap-2"><Link className="bk-link text-xs" href={`/portal/services?resource=${r.id}`}>Edit</Link><Remove table="resources" id={r.id} name={r.name} /></div></td></tr>)}
          </tbody></table></TableWrap>
          <form action={saveResourceAction} className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-4 dark:border-zinc-800" key={er?.id ?? "new-r"}>
            {er ? <input type="hidden" name="id" value={er.id} /> : null}
            <Field label={er ? "Edit" : "Add one"} className="sm:col-span-2"><input name="name" required className="bk-input" defaultValue={er?.name ?? ""} placeholder="Court 3" /></Field>
            <Field label="Type"><select name="kind" className="bk-input" defaultValue={er?.kind ?? resources[0]?.kind ?? "court"}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Order"><input name="sort" type="number" className="bk-input" defaultValue={er?.sort ?? resources.length + 1} /></Field>
            <div className="flex gap-2 sm:col-span-4"><Submit>Save</Submit>{er ? <Link href="/portal/services" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
        <Card title="Opening hours" sub="Customers can only book inside these hours.">
          <form action={saveHoursAction} className="space-y-2">
            {DAYS.map(([d, label]) => {
              const iv = hours[String(d)]?.[0];
              return (
                <div key={d} className="grid grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 text-sm sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)]">
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name={`open_${d}`} defaultChecked={Boolean(iv)} /> {label}</label>
                  <input type="time" step={900} name={`from_${d}`} defaultValue={hhmm(iv?.[0] ?? 600)} aria-label={`${label} opens`} className="bk-input" />
                  <input type="time" step={900} name={`to_${d}`} defaultValue={hhmm(iv?.[1] ?? 1320)} aria-label={`${label} closes`} className="bk-input" />
                </div>
              );
            })}
            <Field label="Bookings can start every" className="pt-2"><select name="slot" defaultValue={ctx.outlet.slot_minutes} className="bk-input">{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
            <Submit>Save hours</Submit>
          </form>
        </Card>
        <Card title="Add-ons" sub="Extras customers can add at checkout, such as a ball, bib set or hair wash.">
          {addons.length ? <ul className="mb-4 space-y-2 text-sm">{addons.map((a) => <li key={a.id} className="flex items-center justify-between gap-3"><span>{a.name} <span className="bk-muted">· {rm(a.price_cents)}</span></span><Remove table="addons" id={a.id} name={a.name} /></li>)}</ul> : <p className="bk-muted mb-4 text-sm">No add-ons yet.</p>}
          <form action={saveAddonAction} className="grid gap-3 sm:grid-cols-[1fr_120px_auto]">
            <Field label="Add-on"><input name="name" required className="bk-input" /></Field>
            <Field label="Price (RM)"><input name="price" inputMode="decimal" required className="bk-input" /></Field>
            <div className="flex items-end"><Submit>Add</Submit></div>
          </form>
        </Card>
      </div>
    </>
  );
}
