"use client";

import { Submit } from "@/components/client";
import { useMemo, useState } from "react";

interface Item { kind: "product" | "service" | "booking" | "pass" | "custom"; id?: string; name: string; cents: number; stock?: number }
interface Line extends Item { qty: number; memberId: string }

const rm = (c: number) => `RM${(c / 100).toFixed(2)}`;

export function Register({ products, services, passes, members, booking, canAdjust, action, counterQr = "" }: {
  counterQr?: string;
  products: Item[]; services: Item[]; passes: Item[]; members: { id: string; name: string }[]; booking: (Item & { customer?: { name: string; phone: string; email: string } }) | null; canAdjust: boolean; action: (fd: FormData) => void;
}) {
  const [lines, setLines] = useState<Line[]>(booking ? [{ ...booking, qty: 1, memberId: "" }] : []);
  const [tab, setTab] = useState<"product" | "service" | "pass">(products.length ? "product" : "service");
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState("cash");
  const [custom, setCustom] = useState({ name: "", amount: "" });
  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.qty * l.cents, 0), [lines]);
  const disc = Math.min(subtotal, Math.max(0, Math.round(Number(discount || 0) * 100)));
  const add = (i: Item) =>
    setLines((ls) => {
      const at = ls.findIndex((l) => l.kind === i.kind && l.id === i.id && i.kind !== "custom");
      if (at >= 0 && i.kind !== "booking" && i.kind !== "pass") return ls.map((l, n) => (n === at ? { ...l, qty: Math.min(l.stock ?? 999, l.qty + 1) } : l));
      if (at >= 0) return ls;
      return [...ls, { ...i, qty: 1, memberId: "" }];
    });
  const list = tab === "product" ? products : tab === "service" ? services : passes;
  return (
    <form action={action} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ kind: l.kind, id: l.id, qty: l.qty, memberId: l.memberId || null, name: l.name, cents: l.cents })))} />
      <section className="bk-card">
        <div className="mb-4 flex gap-2" role="tablist">
          {([["product", "Products"], ["service", "Services"], ["pass", "Packages"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={tab === id ? "bk-btn bk-btn-sm" : "bk-btn-ghost bk-btn-sm"}>{label}</button>
          ))}
        </div>
        {list.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {list.map((i) => (
              <button key={i.id} type="button" disabled={i.kind === "product" && (i.stock ?? 0) <= 0} onClick={() => add(i)} className="rounded-xl border border-zinc-200 p-3 text-left text-sm hover:border-blue-600 disabled:opacity-50 dark:border-zinc-800">
                <span className="block font-semibold text-zinc-950 dark:text-white">{i.name}</span>
                <span className="block font-bold text-blue-600 dark:text-blue-400">{rm(i.cents)}</span>
                {i.kind === "product" ? <span className="bk-muted text-xs">{(i.stock ?? 0) > 0 ? `${i.stock} in stock` : "Out of stock"}</span> : null}
              </button>
            ))}
          </div>
        ) : <p className="bk-muted text-sm">Nothing here yet. Add items in {tab === "product" ? "Inventory" : tab === "service" ? "Services and courts" : "Fill and win back"}.</p>}
        {canAdjust ? (
          <div className="mt-5 grid gap-2 border-t border-zinc-200 pt-4 sm:grid-cols-[1fr_120px_auto] dark:border-zinc-800">
            <input className="bk-input" placeholder="Other item" aria-label="Other item name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <input className="bk-input" placeholder="RM" aria-label="Other item amount" inputMode="decimal" value={custom.amount} onChange={(e) => setCustom({ ...custom, amount: e.target.value })} />
            <button type="button" className="bk-btn-ghost" onClick={() => { const cents = Math.round(Number(custom.amount) * 100); if (custom.name && cents > 0) { setLines((ls) => [...ls, { kind: "custom", name: custom.name, cents, qty: 1, memberId: "" }]); setCustom({ name: "", amount: "" }); } }}>Add</button>
          </div>
        ) : null}
      </section>
      <section className="bk-card h-fit">
        <h2 className="bk-h2">Sale</h2>
        {lines.length ? (
          <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
            {lines.map((l, n) => (
              <li key={n} className="py-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-zinc-950 dark:text-white">{l.name}</span>
                  <span className="font-bold">{rm(l.qty * l.cents)}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {l.kind !== "booking" && l.kind !== "pass" ? (
                    <span className="inline-flex items-center gap-1">
                      <button type="button" aria-label="Less" className="bk-btn-ghost bk-btn-sm" onClick={() => setLines((ls) => ls.map((x, i) => (i === n ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))}>-</button>
                      <span className="w-6 text-center font-bold">{l.qty}</span>
                      <button type="button" aria-label="More" className="bk-btn-ghost bk-btn-sm" onClick={() => setLines((ls) => ls.map((x, i) => (i === n ? { ...x, qty: Math.min(x.stock ?? 999, x.qty + 1) } : x)))}>+</button>
                    </span>
                  ) : null}
                  {members.length ? (
                    <select aria-label="Staff for this item" className="bk-input !w-auto !py-1 text-xs" value={l.memberId} onChange={(e) => setLines((ls) => ls.map((x, i) => (i === n ? { ...x, memberId: e.target.value } : x)))}>
                      <option value="">Staff: cashier</option>
                      {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  ) : null}
                  <button type="button" className="text-xs font-semibold text-red-600" onClick={() => setLines((ls) => ls.filter((_, i) => i !== n))}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="bk-muted mt-3 text-sm">Tap an item to add it.</p>}
        <dl className="mt-3 space-y-1 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{rm(subtotal)}</dd></div>
          {canAdjust ? <div className="flex items-center justify-between gap-3"><dt><label htmlFor="disc">Discount (RM)</label></dt><dd><input id="disc" name="discount" inputMode="decimal" className="bk-input !w-24 !py-1 text-right" value={discount} onChange={(e) => setDiscount(e.target.value)} /></dd></div> : null}
          <div className="flex justify-between text-lg font-extrabold text-zinc-950 dark:text-white"><dt>Total</dt><dd>{rm(subtotal - disc)}</dd></div>
        </dl>
        <fieldset className="mt-4">
          <legend className="bk-label">Paid by</legend>
          <div className="grid grid-cols-2 gap-2">
            {[["cash", "Cash"], ["duitnow_qr", "DuitNow QR"], ["card", "Card terminal"], ["bank_transfer", "Bank transfer"]].map(([v, label]) => (
              <label key={v} className="cursor-pointer"><input type="radio" name="method" value={v} checked={method === v} onChange={() => setMethod(v)} className="peer sr-only" /><span className="block rounded-lg border border-zinc-300 px-3 py-2 text-center text-xs font-semibold peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white dark:border-zinc-700">{label}</span></label>
            ))}
          </div>
          {method === "duitnow_qr" ? (
            counterQr ? (
              <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-3 text-center dark:border-zinc-700">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={counterQr} alt="DuitNow QR for the customer to scan" className="mx-auto w-56 max-w-full" />
                <p className="mt-2 text-sm font-bold text-zinc-950">Ask the customer to scan and pay {rm(subtotal - disc)}</p>
                <p className="text-xs text-zinc-600">Check the money has arrived in your bank app, then press Take payment.</p>
              </div>
            ) : (
              <p className="bk-muted mt-3 text-xs">No QR is saved for this outlet, so show the customer your own QR. The owner can add it under Settings, DuitNow QR at the counter, and it will appear here.</p>
            )
          ) : null}
        </fieldset>
        <div className="mt-4 grid gap-2">
          <input name="name" className="bk-input" placeholder="Customer name (optional)" aria-label="Customer name" defaultValue={booking?.customer?.name ?? ""} />
          <input name="phone" type="tel" className="bk-input" placeholder="Mobile number" aria-label="Mobile number" defaultValue={booking?.customer?.phone ?? ""} />
          <input name="email" type="email" className="bk-input" placeholder="Email for the invoice" aria-label="Email for the invoice" defaultValue={booking?.customer?.email ?? ""} />
        </div>
        <div className="mt-4"><Submit className="bk-btn w-full !py-3">Take payment</Submit></div>
        <p className="bk-muted mt-2 text-center text-xs">Counter sales carry no BookItLah commission.</p>
      </section>
    </form>
  );
}
