import { Submit } from "@/components/client";
import { Badge, Card, Empty, Field, Notice, PageHeader, TableWrap } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { adjustStockAction, archiveAction, saveProductAction } from "../manage-actions";

export const metadata = { title: "Inventory" };

export default async function Inventory({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const [products, moves] = await Promise.all([
    q<any>("SELECT * FROM products WHERE outlet_id = $1 AND active ORDER BY name", [ctx.outlet.id]),
    q<any>("SELECT m.*, p.name FROM stock_moves m JOIN products p ON p.id = m.product_id WHERE p.outlet_id = $1 ORDER BY m.created_at DESC LIMIT 25", [ctx.outlet.id]),
  ]);
  const edit = p.edit ? products.find((x) => x.id === p.edit) : null;
  const value = products.reduce((s, x) => s + x.stock * x.cost_cents, 0);
  return (
    <>
      <PageHeader title="Inventory" sub={`${products.length} products · stock value at cost ${rm(value)}`} />
      <Notice ok={p.ok} err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Products">
          {products.length ? (
            <TableWrap>
              <table className="bk-table">
                <thead><tr><th>Product</th><th>Price</th><th>Cost</th><th>In stock</th><th>Add or remove</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {products.map((x) => (
                    <tr key={x.id}>
                      <td className="font-semibold">{x.name}<div className="bk-muted text-xs font-normal">{x.sku}</div></td>
                      <td>{rm(x.price_cents)}</td><td>{rm(x.cost_cents)}</td>
                      <td>{x.stock} {x.stock <= x.low_stock_at ? <Badge tone="red">Low</Badge> : null}</td>
                      <td>
                        <form action={adjustStockAction} className="flex gap-1.5">
                          <input type="hidden" name="id" value={x.id} />
                          <input name="delta" type="number" required placeholder="+10 or -2" aria-label={`Units to add or remove for ${x.name}`} className="bk-input !w-24 !py-1 text-xs" />
                          <input name="reason" placeholder="Reason" aria-label="Reason" className="bk-input !w-28 !py-1 text-xs" />
                          <Submit className="bk-btn-ghost bk-btn-sm">Apply</Submit>
                        </form>
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <Link className="bk-link text-xs" href={`/portal/inventory?edit=${x.id}`}>Edit</Link>
                          <form action={archiveAction}><input type="hidden" name="table" value="products" /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value="/portal/inventory" /><Submit className="bk-btn-danger" confirm={`Remove ${x.name}?`}>Remove</Submit></form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : <Empty title="No products yet">Add drinks, grips, hair products or anything else you sell at the counter.</Empty>}
        </Card>
        <Card title={edit ? "Edit product" : "Add a product"}>
          <form action={saveProductAction} className="space-y-3" key={edit?.id ?? "new"}>
            {edit ? <input type="hidden" name="id" value={edit.id} /> : null}
            <Field label="Name"><input name="name" required className="bk-input" defaultValue={edit?.name ?? ""} /></Field>
            <Field label="SKU or barcode"><input name="sku" className="bk-input" defaultValue={edit?.sku ?? ""} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Selling price (RM)"><input name="price" inputMode="decimal" required className="bk-input" defaultValue={edit ? (edit.price_cents / 100).toFixed(2) : ""} /></Field>
              <Field label="Cost (RM)"><input name="cost" inputMode="decimal" className="bk-input" defaultValue={edit ? (edit.cost_cents / 100).toFixed(2) : ""} /></Field>
              {!edit ? <Field label="Opening stock"><input name="stock" type="number" min={0} className="bk-input" defaultValue={0} /></Field> : null}
              <Field label="Low stock alert at"><input name="low" type="number" min={0} className="bk-input" defaultValue={edit?.low_stock_at ?? 5} /></Field>
            </div>
            <div className="flex gap-2"><Submit>Save</Submit>{edit ? <Link href="/portal/inventory" className="bk-btn-ghost">Cancel</Link> : null}</div>
          </form>
        </Card>
      </div>
      <Card title="Recent stock movements" className="mt-5">
        {moves.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>When</th><th>Product</th><th>Change</th><th>Reason</th><th>By</th></tr></thead><tbody>
            {moves.map((m) => <tr key={m.id}><td>{new Date(m.created_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" })}</td><td>{m.name}</td><td className={m.delta < 0 ? "text-red-600" : "text-emerald-600"}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td><td>{m.reason}</td><td>{m.by_name}</td></tr>)}
          </tbody></table></TableWrap>
        ) : <p className="bk-muted text-sm">No movements yet.</p>}
      </Card>
    </>
  );
}
