import { Submit } from "@/components/client";
import { Badge, Card, Empty, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { TURNAROUND_DAYS } from "@/lib/rentals";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { removeItemAction, saveItemAction } from "../rental-actions";

export const metadata = { title: "Dresses" };

export default async function Dresses({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const items = await q<any>(
    `SELECT i.*, (SELECT r.status FROM rentals r WHERE r.item_id = i.id AND r.status = 'collected' LIMIT 1) AS out_now,
            (SELECT COUNT(*)::int FROM rentals r WHERE r.item_id = i.id AND r.status = 'returned') AS times
     FROM rental_items i WHERE i.outlet_id = $1 ORDER BY i.active DESC, i.category, i.name`,
    [ctx.outlet.id]
  );
  const e = items.find((i) => i.id === p.edit);
  return (
    <>
      <PageHeader title="Dresses" sub="Everything customers can rent. Each dress can only be out with one customer at a time."><Link href="/portal/rentals" className="bk-btn-ghost">Open rentals</Link></PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title={`Dresses for rent: ${items.filter((i) => i.active).length}`}>
          {items.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Dress</th><th>Size</th><th>Rental fee</th><th>Deposit</th><th>Days</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {i.image ? <img src={i.image} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" /> : <span className="flex h-14 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-500 dark:bg-zinc-800" aria-hidden="true">{i.code || "No photo"}</span>}
                      <span><span className="block font-semibold">{i.name}</span><span className="bk-muted text-xs">{[i.category, i.colour, i.code ? `#${i.code}` : ""].filter(Boolean).join(" · ")}</span></span>
                    </div>
                  </td>
                  <td>{i.size || "-"}</td><td>{rm(i.fee_cents)}</td><td>{i.deposit_cents ? rm(i.deposit_cents) : "None"}</td><td>{i.days}</td>
                  <td>{!i.active ? <Badge>Retired</Badge> : i.out_now ? <Badge tone="amber">Out now</Badge> : <Badge tone="green">In store</Badge>}<div className="bk-muted text-xs">{i.times} past rental{i.times === 1 ? "" : "s"}</div></td>
                  <td><div className="flex justify-end gap-2"><Link className="bk-link text-xs" href={`/portal/dresses?edit=${i.id}`}>Edit</Link><form action={removeItemAction}><input type="hidden" name="id" value={i.id} /><Submit className="bk-link text-xs text-red-700" confirm={`Remove ${i.name}?`}>Remove</Submit></form></div></td>
                </tr>
              ))}
            </tbody></table></TableWrap>
          ) : <Empty title="No dresses yet">Add your first dress with the form. Customers can only book a collection once there is a dress to choose.</Empty>}
          <p className="bk-muted mt-3 text-xs">A dress is kept back for {TURNAROUND_DAYS} day after it returns, for cleaning, before it can go out again.</p>
        </Card>
        <Card title={e ? `Edit ${e.name}` : "Add a dress"}>
          <form action={saveItemAction} className="grid grid-cols-2 gap-3 [&>*]:min-w-0" key={e?.id ?? "new"}>
            {e ? <input type="hidden" name="id" value={e.id} /> : null}
            <Field label="Name" className="col-span-2"><input name="name" required minLength={2} maxLength={80} className="bk-input" defaultValue={e?.name ?? ""} placeholder="Ivory lace wedding gown" /></Field>
            <Field label="Type"><input name="category" maxLength={40} className="bk-input" defaultValue={e?.category ?? ""} placeholder="Wedding gown" /></Field>
            <Field label="Code"><input name="code" maxLength={20} className="bk-input" defaultValue={e?.code ?? ""} placeholder="WG-014" /></Field>
            <Field label="Size"><input name="size" maxLength={20} className="bk-input" defaultValue={e?.size ?? ""} placeholder="M" /></Field>
            <Field label="Colour"><input name="colour" maxLength={30} className="bk-input" defaultValue={e?.colour ?? ""} /></Field>
            <Field label="Rental fee (RM)"><input name="fee" inputMode="decimal" required className="bk-input" defaultValue={e ? (e.fee_cents / 100).toFixed(2) : ""} /></Field>
            <Field label="Deposit (RM)" hint="Returned when the dress comes back."><input name="deposit" inputMode="decimal" className="bk-input" defaultValue={e?.deposit_cents ? (e.deposit_cents / 100).toFixed(2) : ""} /></Field>
            <Field label="Days per rental" hint="Collection day to return day."><input name="days" type="number" min={1} max={30} className="bk-input" defaultValue={e?.days ?? 3} /></Field>
            <Field label="Available"><select name="active" className="bk-input" defaultValue={e && !e.active ? "0" : "1"}><option value="1">Yes, can be rented</option><option value="0">No, retired</option></select></Field>
            <Field label="Photo" hint="JPEG, PNG or WebP, up to 4 MB." className="col-span-2"><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="bk-input" /></Field>
            <Field label="Notes for staff" className="col-span-2"><input name="notes" maxLength={200} className="bk-input" defaultValue={e?.notes ?? ""} /></Field>
            <div className="col-span-2 flex gap-2"><Submit>Save dress</Submit>{e ? <Link href="/portal/dresses" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
      </div>
    </>
  );
}
