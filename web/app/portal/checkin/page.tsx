import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { fmtTime, myNow } from "@/lib/util";
import { scanAction } from "../ops-actions";
import { Scanner } from "./scanner";

export const metadata = { title: "QR check-in" };

export default async function CheckIn({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const waiting = await q<any>(
    `SELECT b.code, b.start_min, b.service_name, c.name FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id
     WHERE b.outlet_id = $1 AND b.date = $2 AND b.status = 'confirmed' ORDER BY b.start_min LIMIT 30`,
    [ctx.outlet.id, myNow().date]
  );
  return (
    <>
      <PageHeader title="QR check-in" sub="Scan the customer's ticket or type the booking code." />
      <Notice ok={p.ok} err={p.err} />
      {p.code ? <p className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">Ticket scanned. Press Check in to confirm the customer has arrived.</p> : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Scan a ticket">
          <form action={scanAction} className="flex items-end gap-2">
            <Field label="Booking code" className="flex-1"><input id="scan-code" name="code" autoFocus autoComplete="off" className="bk-input" placeholder="BK7H2KQ9" defaultValue={p.code ?? ""} /></Field>
            <Submit>Check in</Submit>
          </form>
          <div className="mt-4"><Scanner /></div>
        </Card>
        <Card title="Expected today">
          {waiting.length ? (
            <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {waiting.map((b) => (
                <li key={b.code} className="flex items-center justify-between gap-3 py-2">
                  <span><strong>{fmtTime(b.start_min)}</strong> {b.name ?? "Guest"} <span className="bk-muted">· {b.service_name}</span></span>
                  <form action={scanAction}><input type="hidden" name="code" value={b.code} /><Submit className="bk-btn-ghost bk-btn-sm">Check in {b.code}</Submit></form>
                </li>
              ))}
            </ul>
          ) : <p className="bk-muted text-sm">Nobody is waiting to check in.</p>}
        </Card>
      </div>
    </>
  );
}
