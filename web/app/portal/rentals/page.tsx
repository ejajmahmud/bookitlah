import { Submit } from "@/components/client";
import { Badge, Card, Empty, Field, Notice, PageHeader, Stat, TableWrap } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { itemsFor, rentalBoard } from "@/lib/rentals";
import { atLeast, portalCtx } from "@/lib/session";
import { addDays, fmtDate, fmtTime, isDate, rm } from "@/lib/util";
import Link from "next/link";
import { newRentalAction, rentalStepAction } from "../rental-actions";

export const metadata = { title: "Rentals" };

function Step({ id, step, label, tone = "bk-btn", confirm, keep }: { id: string; step: string; label: string; tone?: string; confirm?: string; keep?: boolean }) {
  return (
    <form action={rentalStepAction}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="step" value={step} />
      {keep ? <input type="hidden" name="keep" value="1" /> : null}
      <Submit className={`${tone} !px-3 !py-1.5 !text-xs`} confirm={confirm}>{label}</Submit>
    </form>
  );
}

const who = (r: any) => <><span className="block font-semibold">{r.customer_name ?? "Customer"}</span><span className="bk-muted text-xs">{r.customer_phone || "No phone"}</span></>;
const dress = (r: any) => <><span className="block font-semibold">{r.item_name}</span><span className="bk-muted text-xs">{[r.item_size ? `Size ${r.item_size}` : "", r.item_colour, r.item_code ? `#${r.item_code}` : ""].filter(Boolean).join(" · ")}</span></>;
const money = (r: any) => <><span className="block">{rm(r.fee_cents)}{r.price_cents != null && r.paid_cents >= r.price_cents && r.price_cents > 0 ? <span className="ml-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">paid</span> : r.price_cents > 0 ? <span className="ml-1 text-xs font-semibold text-amber-700 dark:text-amber-400">to pay</span> : null}</span>{r.deposit_cents ? <span className="bk-muted text-xs">Deposit {rm(r.deposit_cents)}, {r.deposit_status}</span> : null}</>;

export default async function Rentals({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const board = await rentalBoard(ctx.outlet.id);
  const date = isDate(p.date) && p.date >= board.today ? p.date : board.today;
  const items = await itemsFor(ctx.outlet.id, date);
  const overdue = board.out.filter((r) => r.return_date < board.today);
  return (
    <>
      <PageHeader title="Rentals" sub="Every dress that is reserved, out with a customer, or due back.">{atLeast(ctx, "manager") ? <Link href="/portal/dresses" className="bk-btn-ghost">Manage dresses</Link> : null}</PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="To collect today" value={board.collecting.length} />
        <Stat label="Out with customers" value={board.out.length} />
        <Stat label="Overdue" value={overdue.length} hint={overdue.length ? "Call these customers" : "Nothing late"} />
        <Stat label="Coming up" value={board.upcoming.length} />
      </div>

      <Card title="Collecting today" sub="Hand the dress over, take the fee and the deposit, then mark it collected." className="mt-5">
        {board.collecting.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>Time</th><th>Customer</th><th>Dress</th><th>Fee</th><th>Back by</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {board.collecting.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap font-semibold">{r.collect_date < board.today ? <span className="block text-xs text-red-700 dark:text-red-400">{fmtDate(r.collect_date)}</span> : null}{r.start_min != null ? fmtTime(r.start_min) : "-"}</td>
                <td>{who(r)}</td><td>{dress(r)}</td><td>{money(r)}</td><td className="whitespace-nowrap">{fmtDate(r.return_date)}</td>
                <td><div className="flex flex-wrap justify-end gap-2">{r.booking_code ? <Link className="bk-btn-ghost !px-3 !py-1.5 !text-xs" href={`/portal/bookings?q=${r.booking_code}`}>Take payment</Link> : null}<Step id={r.id} step="collect" label="Mark collected" /><Step id={r.id} step="cancel" label="Cancel" tone="bk-btn-ghost" confirm="Cancel this rental and free the dress?" /></div></td>
              </tr>
            ))}
          </tbody></table></TableWrap>
        ) : <Empty title="No collections today">Reserved dresses appear here on their collection day.</Empty>}
      </Card>

      <Card title="Out with customers" sub="Sorted by the date each dress is due back." className="mt-5">
        {board.out.length ? (
          <TableWrap><table className="bk-table"><thead><tr><th>Due back</th><th>Customer</th><th>Dress</th><th>Fee</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {board.out.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap font-semibold">{fmtDate(r.return_date)}{r.return_date < board.today ? <div><Badge tone="red">Overdue</Badge></div> : r.return_date === board.today ? <div><Badge tone="amber">Due today</Badge></div> : null}</td>
                <td>{who(r)}</td><td>{dress(r)}</td><td>{money(r)}</td>
                <td><div className="flex flex-wrap justify-end gap-2"><Step id={r.id} step="return" label={r.deposit_cents ? "Returned, refund deposit" : "Mark returned"} />{r.deposit_cents ? <Step id={r.id} step="return" keep label="Returned, keep deposit" tone="bk-btn-ghost" confirm="Keep the deposit for damage or a late return?" /> : null}</div></td>
              </tr>
            ))}
          </tbody></table></TableWrap>
        ) : <Empty title="Nothing is out">Dresses marked as collected appear here until they come back.</Empty>}
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card title="Coming up">
          {board.upcoming.length ? (
            <TableWrap><table className="bk-table"><thead><tr><th>Collection</th><th>Customer</th><th>Dress</th><th>Back by</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {board.upcoming.map((r) => (
                <tr key={r.id}><td className="whitespace-nowrap font-semibold">{fmtDate(r.collect_date)}{r.start_min != null ? <span className="bk-muted block text-xs font-normal">{fmtTime(r.start_min)}</span> : null}</td><td>{who(r)}</td><td>{dress(r)}</td><td className="whitespace-nowrap">{fmtDate(r.return_date)}</td><td><div className="flex justify-end"><Step id={r.id} step="cancel" label="Cancel" tone="bk-btn-ghost" confirm="Cancel this rental and free the dress?" /></div></td></tr>
              ))}
            </tbody></table></TableWrap>
          ) : <Empty title="No future rentals">Reservations made online or at the counter appear here.</Empty>}
          {board.closed.length ? (
            <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">Recently returned or cancelled ({board.closed.length})</summary>
              <ul className="mt-2 divide-y divide-zinc-200 text-sm dark:divide-zinc-800">{board.closed.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{r.item_name}, {r.customer_name ?? "Customer"}</span><span className="bk-muted text-xs">{r.status === "returned" ? `Returned${r.deposit_cents ? `, deposit ${r.deposit_status}` : ""}` : "Cancelled"} · {fmtDate(r.collect_date)}</span></li>)}</ul>
            </details>
          ) : null}
        </Card>

        <Card title="Reserve a dress" sub="For a customer at the counter or on the phone.">
          <form method="get" className="mb-4 flex items-end gap-2 [&>*]:min-w-0">
            <Field label="Collection date" className="flex-1"><input type="date" name="date" defaultValue={date} min={board.today} max={addDays(board.today, 365)} className="bk-input" /></Field>
            <button className="bk-btn-ghost">Check dresses</button>
          </form>
          {items.length ? (
            <form action={newRentalAction} className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <input type="hidden" name="date" value={date} />
              <Field label={`Dress, for ${fmtDate(date)}`} className="col-span-2"><select name="item" required defaultValue="" className="bk-input"><option value="" disabled>Choose a dress</option>{items.map((i: any) => <option key={i.id} value={i.id} disabled={!i.free}>{i.name}{i.size ? `, ${i.size}` : ""} · {rm(i.fee_cents)}{i.free ? "" : ` · free from ${fmtDate(i.free_from)}`}</option>)}</select></Field>
              <Field label="Collection time"><input type="time" name="time" required step={900} className="bk-input" /></Field>
              <Field label="Return date" hint="Empty = the dress's usual days."><input type="date" name="return" min={addDays(date, 1)} max={addDays(date, 30)} className="bk-input" /></Field>
              <Field label="Customer name" className="col-span-2"><input name="name" required minLength={2} maxLength={80} className="bk-input" /></Field>
              <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" placeholder="012-345 6789" /></Field>
              <Field label="Email"><input name="email" type="email" className="bk-input" /></Field>
              <Field label="Notes" className="col-span-2"><input name="notes" maxLength={200} className="bk-input" placeholder="Alterations, event date" /></Field>
              <div className="col-span-2"><Submit>Reserve and book collection</Submit></div>
            </form>
          ) : <p className="bk-muted text-sm">Add a dress first, in <Link className="bk-link" href="/portal/dresses">Dresses</Link>.</p>}
        </Card>
      </div>
    </>
  );
}
