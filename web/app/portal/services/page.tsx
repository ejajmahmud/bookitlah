import { industryOf, RESOURCE_KINDS } from "@/lib/industries";
import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { fmtTime, hhmm, rm } from "@/lib/util";
import Link from "next/link";
import { archiveAction, removeWalkinWindowAction, saveAddonAction, saveHoursAction, saveResourceAction, saveServiceAction, saveWalkinWindowAction } from "../manage-actions";

export const metadata = { title: "Services and courts" };

const DAYS = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]] as const;
const KINDS = RESOURCE_KINDS;

function Remove({ table, id, name }: { table: string; id: string; name: string }) {
  return (
    <form action={archiveAction}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value="/portal/services" /><Submit className="bk-btn-danger" confirm={`Remove ${name}? Existing bookings are kept.`}>Remove</Submit></form>
  );
}

export default async function Services({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const ind = industryOf(ctx.outlet);
  const [services, resources, addons] = await Promise.all([
    q<any>("SELECT * FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [ctx.outlet.id]),
    q<any>("SELECT * FROM addons WHERE outlet_id = $1 AND active ORDER BY name", [ctx.outlet.id]),
  ]);
  const windows = await q<any>("SELECT * FROM walkin_windows WHERE outlet_id = $1 ORDER BY start_min", [ctx.outlet.id]);
  const es = p.service ? services.find((s) => s.id === p.service) : null;
  const er = p.resource ? resources.find((r) => r.id === p.resource) : null;
  const hours = (ctx.outlet.open_hours ?? {}) as Record<string, [number, number][]>;
  return (
    <>
      <PageHeader title={`Services and ${ind.units.toLowerCase()}`} sub={`What ${ind.customers.toLowerCase()} can book, where, and when you are open.`} />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Services" sub="Each service has a length and a base price.">
          <TableWrap><table className="bk-table"><thead><tr><th>Service</th><th>Length</th><th>Price</th><th>Uses</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {services.map((s) => <tr key={s.id}><td className="font-semibold">{s.name}</td><td>{s.duration_min} min</td><td>{rm(s.price_cents)}{s.per_person ? " per person" : ""}{s.weekend_price_cents != null ? <div className="bk-muted text-xs">{rm(s.weekend_price_cents)} Fri to Sun</div> : null}</td><td>{s.resource_kind || "Any"}</td><td><div className="flex justify-end gap-2"><Link className="bk-link text-xs" href={`/portal/services?service=${s.id}`}>Edit</Link><Remove table="services" id={s.id} name={s.name} /></div></td></tr>)}
          </tbody></table></TableWrap>
          <form action={saveServiceAction} className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-4 dark:border-zinc-800" key={es?.id ?? "new-s"}>
            {es ? <input type="hidden" name="id" value={es.id} /> : null}
            <Field label={es ? "Edit service" : "New service"} className="sm:col-span-2"><input name="name" required className="bk-input" defaultValue={es?.name ?? ""} placeholder={ind.starter[0]?.name ?? "Service name"} /></Field>
            <Field label="Minutes"><input name="duration" type="number" min={15} step={15} required className="bk-input" defaultValue={es?.duration_min ?? 60} /></Field>
            <Field label="Price (RM)"><input name="price" inputMode="decimal" required className="bk-input" defaultValue={es ? (es.price_cents / 100).toFixed(2) : ""} /></Field>
            <Field label="Can be booked on" className="sm:col-span-2"><select name="kind" className="bk-input" defaultValue={es?.resource_kind ?? ""}><option value="">Any {ind.unit.toLowerCase()}</option>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}s only</option>)}</select></Field>
            <Field label="Order"><input name="sort" type="number" className="bk-input" defaultValue={es?.sort ?? services.length} /></Field>
            <Field label="Friday to Sunday price (RM)" hint="Leave empty to charge the same every day."><input name="weekend_price" inputMode="decimal" className="bk-input" defaultValue={es?.weekend_price_cents != null ? (es.weekend_price_cents / 100).toFixed(2) : ""} /></Field>
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm font-semibold"><input type="checkbox" name="per_person" defaultChecked={es?.per_person ?? false} /> Price is per person</label>
            <Field label="Fewest people"><input name="min_pax" type="number" min={1} max={100} className="bk-input" defaultValue={es?.min_pax ?? 1} /></Field>
            <Field label="Most people"><input name="max_pax" type="number" min={1} max={100} className="bk-input" defaultValue={es?.max_pax ?? 1} /></Field>
            <Field label="Short description" hint="Shown under the service on your booking page." className="sm:col-span-4"><input name="description" maxLength={200} className="bk-input" defaultValue={es?.description ?? ""} /></Field>
            <div className="flex items-end gap-2"><Submit>Save</Submit>{es ? <Link href="/portal/services" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
        <Card title={ind.units} sub="Each one can hold one booking at a time.">
          <TableWrap><table className="bk-table"><thead><tr><th>Name</th><th>Type</th><th>Online booking</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {resources.map((r) => <tr key={r.id}><td className="font-semibold">{r.name}</td><td className="capitalize">{r.kind}</td><td>{r.online === false ? "Walk-in only" : "Yes"}</td><td><div className="flex justify-end gap-2"><Link className="bk-link text-xs" href={`/portal/services?resource=${r.id}`}>Edit</Link><Remove table="resources" id={r.id} name={r.name} /></div></td></tr>)}
          </tbody></table></TableWrap>
          <form action={saveResourceAction} className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-4 dark:border-zinc-800" key={er?.id ?? "new-r"}>
            {er ? <input type="hidden" name="id" value={er.id} /> : null}
            <Field label={er ? "Edit" : "Add one"} className="sm:col-span-2"><input name="name" required className="bk-input" defaultValue={er?.name ?? ""} placeholder={`${ind.unit} ${resources.length + 1}`} /></Field>
            <Field label="Type"><select name="kind" className="bk-input" defaultValue={er?.kind ?? resources[0]?.kind ?? ind.kind}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Order"><input name="sort" type="number" className="bk-input" defaultValue={er?.sort ?? resources.length + 1} /></Field>
            <Field label="Online booking" hint="Walk-in only hides it from customers booking online. Staff can still book it at the counter." className="sm:col-span-4"><select name="online" className="bk-input" defaultValue={er?.online === false ? "0" : "1"}><option value="1">Customers can book it online</option><option value="0">Walk-in only</option></select></Field>
            <div className="flex gap-2 sm:col-span-4"><Submit>Save</Submit>{er ? <Link href="/portal/services" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
        <Card title="Walk-in only hours" sub="Hours you keep for walk-ins. Customers cannot book them online. Staff can still book them at the counter.">
          {windows.length ? (
            <ul className="mb-4 space-y-2 text-sm">
              {windows.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3">
                  <span>{resources.find((r) => r.id === w.resource_id)?.name ?? `All ${ind.units.toLowerCase()}`}: {fmtTime(w.start_min)} to {fmtTime(w.end_min)} <span className="bk-muted">· {DAYS.filter(([d]) => (w.days as number[]).includes(d)).map(([, l]) => l.slice(0, 3)).join(", ")}</span></span>
                  <form action={removeWalkinWindowAction}><input type="hidden" name="id" value={w.id} /><Submit className="bk-btn-danger">Remove</Submit></form>
                </li>
              ))}
            </ul>
          ) : <p className="bk-muted mb-4 text-sm">None set. Every open hour can be booked online.</p>}
          <form action={saveWalkinWindowAction} className="grid gap-3 sm:grid-cols-3">
            <Field label="Applies to"><select name="resource" className="bk-input"><option value="">All of them</option>{resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
            <Field label="From"><input name="from" type="time" step={900} required className="bk-input" /></Field>
            <Field label="To"><input name="to" type="time" step={900} required className="bk-input" /></Field>
            <fieldset className="sm:col-span-3"><legend className="bk-label">Days</legend><div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{DAYS.map(([d, l]) => <label key={d} className="flex items-center gap-2"><input type="checkbox" name="day" value={d} defaultChecked /> {l}</label>)}</div></fieldset>
            <div className="sm:col-span-3"><Submit>Add walk-in only hours</Submit></div>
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
