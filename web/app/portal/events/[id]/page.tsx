import { PrintButton, Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { kindLabel, loadEvent, MONEY_LABEL, MONEY_TONE, type PlanSession } from "@/lib/groupevents";
import { METHOD_LABEL, INVOICE_METHODS } from "@/lib/invoicing";
import { q } from "@/lib/db";
import { portalCtx } from "@/lib/session";
import { fmtDate, fmtTime, rm } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelEventAction, emailEventInvoiceAction, issueEventInvoiceAction, payEventAction } from "../actions";

export const metadata = { title: "Event" };

export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const loaded = await loadEvent(id, ctx.business.id, ctx.outlets.map((o) => o.id));
  if (!loaded) notFound();
  const { event, sessions, invoice, money } = loaded;
  const live = invoice && invoice.status !== "void" ? invoice : null;
  const payments = live ? await q<any>("SELECT * FROM payments WHERE invoice_id = $1 AND status = 'paid' ORDER BY paid_at", [live.id]) : [];
  const cancelled = event.status === "cancelled";
  const extras = (event.extras as any[]) ?? [];
  const plan = (event.plan as PlanSession[]) ?? [];
  const count = sessions.length || plan.reduce((t, s) => t + s.units, 0);
  const depositText = event.deposit_type === "percent" ? `${event.deposit_value}% of the total` : event.deposit_type === "fixed" ? "fixed amount" : "none asked";
  return (
    <>
      <PageHeader title={event.title} sub={`${kindLabel(event.kind)} ${event.code} · ${event.outlet_name} · ${event.pax} people${event.company ? ` · ${event.company}` : ""}`}>
        <Badge tone={MONEY_TONE[money.state]}>{MONEY_LABEL[money.state]}</Badge>
        {!cancelled ? <Badge tone={money.held ? "green" : "amber"}>{money.held ? "Slots reserved" : "Slots not held yet"}</Badge> : null}
        <Link href="/portal/events" className="bk-btn-ghost">All events</Link>
        <PrintButton />
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total" value={rm(money.totalCents)} hint={`${count} session${count === 1 ? "" : "s"}${extras.length ? `, ${extras.length} extra charge${extras.length === 1 ? "" : "s"}` : ""}`} />
        <Stat label="Deposit" value={rm(money.depositCents)} hint={depositText} />
        <Stat label="Paid" value={rm(money.paidCents)} hint={money.creditedCents > 0 ? `${rm(money.creditedCents)} credited` : undefined} />
        <Stat label="Balance due" value={rm(money.balanceCents)} hint={money.depositDueCents > 0 ? `${rm(money.depositDueCents)} of it is the deposit` : undefined} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-5">
          {!money.held && !cancelled ? (
            <Card title="Sessions" sub={`These slots are not taken yet. They are reserved on the calendar when the deposit of ${rm(money.depositCents)} is paid.`}>
              <TableWrap><table className="bk-table"><thead><tr><th>Date</th><th>Time</th><th>Service</th><th>Courts or rooms</th><th>Price</th><th>Status</th></tr></thead><tbody>
                {plan.map((s, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap font-semibold">{fmtDate(s.date)}</td>
                    <td className="whitespace-nowrap">{fmtTime(s.startMin)} to {fmtTime(s.endMin)}</td>
                    <td>{s.serviceName}</td>
                    <td>{s.units}</td>
                    <td className="whitespace-nowrap">{rm(s.unitCents * s.units)}{s.pax > 1 ? <div className="bk-muted text-xs">{rm(Math.round(s.unitCents / s.pax))} a person</div> : null}</td>
                    <td><Badge tone="amber">Not held yet</Badge></td>
                  </tr>
                ))}
              </tbody></table></TableWrap>
              <p className="bk-muted mt-3 text-xs">Until then another customer can still book these times. If one has gone when the deposit is recorded, the payment is refused and you are told which session.</p>
            </Card>
          ) : (
          <Card title="Sessions" sub={cancelled && !sessions.length ? "The slots were never taken." : "Each one is a booking on the calendar. Payments on the event are spread over them in date order."}>
            <TableWrap><table className="bk-table"><thead><tr><th>Date</th><th>Time</th><th>Service</th><th>Court or room</th><th>Price</th><th>Paid</th><th>Status</th></tr></thead><tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap font-semibold">{fmtDate(s.date)}</td>
                  <td className="whitespace-nowrap">{fmtTime(s.start_min)} to {fmtTime(s.end_min)}</td>
                  <td>{s.service_name}<div className="bk-muted text-xs"><Link className="bk-link" href={`/portal/bookings?date=${s.date}&q=${s.code}`}>{s.code}</Link></div></td>
                  <td>{s.resource_name}</td>
                  <td className="whitespace-nowrap">{rm(s.price_cents)}</td>
                  <td className="whitespace-nowrap">{rm(s.paid_cents)}</td>
                  <td><StatusBadge status={s.status} /></td>
                </tr>
              ))}
            </tbody></table></TableWrap>
          </Card>
          )}
          {extras.length ? (
            <Card title="Extra charges">
              <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">{extras.map((x, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{x.name}{x.qty > 1 ? ` x ${x.qty}` : ""}</span><span className="font-semibold">{rm(x.qty * x.cents)}</span></li>)}</ul>
            </Card>
          ) : null}
          <Card title="Contact">
            <p className="text-sm text-zinc-800 dark:text-zinc-200"><strong>{event.customer_name}</strong>{event.customer_phone ? ` · ${event.customer_phone}` : ""}{event.customer_email ? ` · ${event.customer_email}` : ""}</p>
            {event.notes ? <p className="bk-muted mt-2 text-sm">Notes: {event.notes}</p> : null}
            <p className="bk-muted mt-2 text-xs">Booked by {event.by_name || "staff"} on {new Date(event.created_at).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" })}.</p>
          </Card>
        </div>
        <div className="no-print grid content-start gap-5">
          <Card title="Invoice">
            {live ? (
              <>
                <p className="text-sm text-zinc-800 dark:text-zinc-200">Invoice <strong>{live.number}</strong>, issued {fmtDate(live.date)}{live.due_date ? `, balance due by ${fmtDate(live.due_date)}` : ""}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/portal/invoices/${live.id}`} className="bk-btn-ghost bk-btn-sm">Open invoice</Link>
                  <a href={`/invoice/${live.id}`} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost bk-btn-sm">Customer view</a>
                  <form action={emailEventInvoiceAction}><input type="hidden" name="id" value={event.id} /><Submit className="bk-btn-ghost bk-btn-sm">Email to customer</Submit></form>
                </div>
              </>
            ) : cancelled ? <p className="bk-muted text-sm">{invoice ? `Invoice ${invoice.number} was voided when the event was cancelled.` : "No invoice was issued."}</p> : (
              <>
                <p className="bk-muted text-sm">No invoice yet. Issuing it emails the customer the total, the deposit to pay now and the balance.</p>
                <form action={issueEventInvoiceAction} className="mt-3"><input type="hidden" name="id" value={event.id} /><Submit>Issue invoice now</Submit></form>
              </>
            )}
          </Card>
          {!cancelled && money.balanceCents > 0 ? (
            <Card title="Record a payment" sub={money.depositDueCents > 0 ? `The deposit of ${rm(money.depositDueCents)} is due now.${money.held ? "" : " Paying it reserves the slots."}` : `The balance is ${rm(money.balanceCents)}.`}>
              <form action={payEventAction} className="space-y-3">
                <input type="hidden" name="id" value={event.id} />
                <Field label="Amount received (RM)" hint="Any amount up to the balance."><input name="amount" inputMode="decimal" required defaultValue={(money.dueNowCents / 100).toFixed(2)} className="bk-input" /></Field>
                <Field label="Paid by"><select name="method" defaultValue="bank_transfer" className="bk-input">{INVOICE_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></Field>
                <Submit>Record payment</Submit>
                {!live ? <p className="bk-muted text-xs">The invoice is issued automatically with the first payment.</p> : null}
              </form>
            </Card>
          ) : null}
          {payments.length ? (
            <Card title="Payments received">
              <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">{payments.map((x) => <li key={x.id} className="flex justify-between gap-3 py-2"><span>{fmtDate(x.date)} · {METHOD_LABEL[x.method] ?? x.method}</span><span className="font-semibold">{rm(x.amount_cents)}</span></li>)}</ul>
            </Card>
          ) : null}
          {!cancelled ? (
            <Card title="Cancel the event" sub="Frees any reserved slots. An unpaid invoice is voided. Money already paid is not refunded automatically.">
              <form action={cancelEventAction}><input type="hidden" name="id" value={event.id} /><Submit className="bk-btn-ghost" confirm={`Cancel ${event.title}?`}>Cancel event</Submit></form>
            </Card>
          ) : money.paidCents > 0 && live ? (
            <Card title="Money already paid">
              <p className="text-sm text-zinc-800 dark:text-zinc-200">{rm(money.paidCents)} was paid before this event was cancelled. Open the invoice to issue a credit note, and return the money as agreed with the customer.</p>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
