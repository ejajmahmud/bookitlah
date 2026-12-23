"use client";

import { useState } from "react";

interface Line {
  key: number;
  name: string;
  qty: string;
  price: string;
}

const MAX = 30;

function toCents(v: string) {
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

function rm(cents: number) {
  return `RM${(cents / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Line items for a new invoice. The total shown here is only a preview: the server works out the real figures again. */
export function InvoiceLines() {
  const [lines, setLines] = useState<Line[]>([{ key: 1, name: "", qty: "1", price: "" }]);
  const [next, setNext] = useState(2);
  const [discount, setDiscount] = useState("");
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = lines.reduce((s, l) => s + Math.max(0, Math.round(Number(l.qty) || 0)) * toCents(l.price), 0);
  const off = Math.min(toCents(discount), subtotal);
  return (
    <div>
      <div className="bk-muted mb-1 hidden grid-cols-[minmax(0,1fr)_5rem_8rem_5rem_2.5rem] gap-2 text-xs font-semibold sm:grid" aria-hidden="true">
        <span>Description</span>
        <span>Qty</span>
        <span>Unit price (RM)</span>
        <span className="text-right">Amount</span>
        <span />
      </div>
      <ul className="space-y-3 sm:space-y-2">
        {lines.map((l, i) => (
          <li key={l.key} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] gap-2 rounded-xl border border-zinc-200 p-2 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_5rem_2.5rem] sm:items-center sm:rounded-none sm:border-0 sm:p-0 dark:border-zinc-800">
            <input name="line_name" value={l.name} onChange={(e) => set(l.key, { name: e.target.value })} required maxLength={200} placeholder="What is being charged" aria-label={`Line ${i + 1} description`} className="bk-input col-span-3 sm:col-span-1" />
            <input name="line_qty" value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })} required type="number" inputMode="numeric" min={1} max={999} step={1} aria-label={`Line ${i + 1} quantity`} className="bk-input" />
            <input name="line_price" value={l.price} onChange={(e) => set(l.key, { price: e.target.value })} required type="number" inputMode="decimal" min={0} max={1000000} step="0.01" placeholder="0.00" aria-label={`Line ${i + 1} unit price in ringgit`} className="bk-input" />
            <span className="hidden text-right text-sm font-semibold tabular-nums text-zinc-800 sm:block dark:text-zinc-200">{rm(Math.max(0, Math.round(Number(l.qty) || 0)) * toCents(l.price))}</span>
            <button type="button" className="flex h-9 w-9 items-center justify-center justify-self-end rounded-lg border border-zinc-300 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" /></svg>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="bk-btn-ghost bk-btn-sm"
          disabled={lines.length >= MAX}
          onClick={() => {
            setLines((ls) => [...ls, { key: next, name: "", qty: "1", price: "" }]);
            setNext((n) => n + 1);
          }}
        >
          Add a line
        </button>
        <span className="bk-muted text-xs">{lines.length} of {MAX} lines</span>
      </div>
      <div className="mt-5 flex justify-end border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <div className="w-full max-w-xs space-y-2 text-sm">
          <div className="flex items-center justify-between gap-4 text-zinc-700 dark:text-zinc-300"><span>Subtotal</span><span className="tabular-nums">{rm(subtotal)}</span></div>
          <label className="flex items-center justify-between gap-4 text-zinc-700 dark:text-zinc-300">
            <span>Discount (RM)</span>
            <input name="discount" value={discount} onChange={(e) => setDiscount(e.target.value)} type="number" inputMode="decimal" min={0} step="0.01" placeholder="0.00" className="bk-input !w-28 text-right" />
          </label>
          <div className="flex items-center justify-between gap-4 border-t border-zinc-200 pt-2 text-base font-bold text-zinc-950 dark:border-zinc-800 dark:text-white" aria-live="polite"><span>Total</span><span className="tabular-nums">{rm(subtotal - off)}</span></div>
        </div>
      </div>
    </div>
  );
}
