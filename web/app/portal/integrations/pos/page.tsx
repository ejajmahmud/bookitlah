import { AutoRefresh } from "@/components/auto-refresh";
import { Submit } from "@/components/client";
import { Notice } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { posProvider } from "@/lib/integrations";
import { POS_TENDERS, posDay, syncPos } from "@/lib/possync";
import { portalCtx } from "@/lib/session";
import { fmtDate, myNow, rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";
import { offlinePosAction, takePosPaymentAction } from "../actions";

export const metadata = { title: "POS screen (demo)" };

/** A simulated till. It stands in for the venue's own POS so the two-way link can be shown end to end. */
export default async function PosScreen({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner" });
  const conn = await syncPos(ctx.business.id);
  if (!conn || conn.status !== "connected") redirect("/portal/integrations");
  const today = myNow().date;
  const day = await posDay(ctx.business.id, today, conn.online_tender);
  const box = "rounded-2xl border border-zinc-700 bg-zinc-900 p-4";
  return (
    <div className="rounded-3xl bg-zinc-950 p-4 text-zinc-100 sm:p-6">
      <AutoRefresh seconds={4} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Demo POS, simulated till</p>
          <h1 className="mt-1 text-2xl font-bold text-white">{posProvider(conn.provider)?.name} · {conn.store_code}</h1>
          <p className="mt-1 text-sm text-zinc-400">{fmtDate(today)}. This screen stands in for your POS. Orders arrive from BookItLah by themselves.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${conn.offline ? "bg-red-500 text-white" : "bg-emerald-500 text-zinc-950"}`}>{conn.offline ? "Offline" : "Online"}</span>
          <form action={offlinePosAction}><input type="hidden" name="to" value={conn.offline ? "0" : "1"} /><Submit className="rounded-full border border-zinc-600 px-3 py-1.5 text-xs font-bold text-zinc-100 hover:bg-zinc-800">{conn.offline ? "Bring POS back online" : "Simulate POS offline"}</Submit></form>
          <Link href="/portal/integrations" className="rounded-full border border-zinc-600 px-3 py-1.5 text-xs font-bold text-zinc-100 hover:bg-zinc-800">Back to BookItLah</Link>
        </div>
      </div>
      <div className="mt-3"><Notice ok={p.ok} err={p.err} /></div>
      {conn.offline ? <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-200">The POS is offline. Bookings still work in BookItLah. {day.queued.length} record{day.queued.length === 1 ? " is" : "s are"} waiting and will be sent once, when the POS is back.</p> : null}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={box}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-400">Open orders, waiting for payment ({day.open.length})</h2>
          {day.open.length ? (
            <ul className="mt-3 grid gap-3">
              {day.open.map((o) => (
                <li key={o.id} className="rounded-xl border border-zinc-700 bg-zinc-950 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-400">Order {o.pos_no} · {o.event_id ? (o.item_code === "DEPOSIT" ? "Event deposit" : "Event balance") : `Item ${o.item_code}`} · {o.event_id ? "Event" : "Booking"} {o.ref}</p>
                      <p className="mt-0.5 text-lg font-bold text-white">{o.title}</p>
                      <p className="text-sm text-zinc-300">{o.detail}</p>
                    </div>
                    <p className="text-2xl font-bold text-white">{rm(o.amount_cents)}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {POS_TENDERS.map((t) => (
                      <form key={t.key} action={takePosPaymentAction}>
                        <input type="hidden" name="id" value={o.id} /><input type="hidden" name="tender" value={t.key} />
                        <Submit className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-emerald-400">{t.label}</Submit>
                      </form>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-zinc-400">No open orders. A walk-in or online booking made in BookItLah for today appears here within a few seconds.</p>}
          <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-zinc-400">Paid today ({day.paid.length})</h2>
          {day.paid.length ? (
            <ul className="mt-3 divide-y divide-zinc-800 text-sm">
              {day.paid.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                  <span className="min-w-0"><span className="font-semibold text-white">{o.pos_no}</span> <span className="text-zinc-300">{o.title} · {o.ref}</span></span>
                  <span className="flex items-center gap-2"><span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-200">{o.tender}</span><span className="font-bold text-white">{rm(o.amount_cents)}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-zinc-400">Nothing paid yet today.</p>}
          {day.voided.length ? <p className="mt-4 text-xs text-zinc-500">Voided today after a cancellation in BookItLah: {day.voided.map((o) => `${o.pos_no} (${o.ref})`).join(", ")}.</p> : null}
        </section>
        <aside className={`${box} content-start`}>
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-400">Closing tally</h2>
          <dl className="mt-3 divide-y divide-zinc-800 text-sm">
            {day.tenders.length ? day.tenders.map((t) => (
              <div key={t.label} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-zinc-200">{t.label} <span className="text-xs text-zinc-500">({t.count}){t.outsideDrawer ? ", not in the drawer" : ""}</span></dt>
                <dd className="font-semibold text-white">{rm(t.cents)}</dd>
              </div>
            )) : <p className="py-2 text-zinc-400">No payments yet.</p>}
            <div className="flex items-center justify-between gap-3 py-2"><dt className="font-bold text-white">Total sales</dt><dd className="font-bold text-white">{rm(day.totalCents)}</dd></div>
            <div className="flex items-center justify-between gap-3 py-2"><dt className="font-bold text-amber-300">Cash expected in the drawer</dt><dd className="font-bold text-amber-300">{rm(day.drawerCents)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-zinc-500">Bookings are already in this tally, so staff do not type a sale twice and there is no extra total to add at closing.</p>
        </aside>
      </div>
    </div>
  );
}
