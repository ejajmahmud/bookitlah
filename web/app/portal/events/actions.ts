"use server";

import { q1 } from "@/lib/db";
import { back, str } from "@/lib/form";
import { cancelGroupEvent, createGroupEvent, GroupEventError, issueEventInvoice, loadEvent, MAX_EXTRAS, payGroupEvent } from "@/lib/groupevents";
import { emailInvoiceDocument, INVOICE_METHODS } from "@/lib/invoicing";
import { offerWaitlist } from "@/lib/messages";
import { syncPos } from "@/lib/possync";
import { audit, portalCtx } from "@/lib/session";
import { parseHhmm, rm, toCents } from "@/lib/util";
import { redirect } from "next/navigation";

const LIST = "/portal/events";
const NEW = "/portal/events/new";
const ROWS = 6;

const page = (id: string) => `${LIST}/${id}`;
const ok = (msg: string) => `?ok=${encodeURIComponent(msg)}`;

async function own(ctx: Awaited<ReturnType<typeof portalCtx>>, id: string) {
  const loaded = await loadEvent(id, ctx.business.id, ctx.outlets.map((o) => o.id));
  if (!loaded) back(LIST, { err: "Event not found." });
  return loaded;
}

/** Book an event. With "Save and issue invoice now" the invoice is raised and emailed in the same step. */
export async function createEventAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const sessions = [];
  for (let i = 0; i < ROWS; i++) {
    const serviceId = str(fd, `s_service_${i}`, 60);
    if (!serviceId) continue;
    const start = parseHhmm(str(fd, `s_time_${i}`, 5));
    const price = str(fd, `s_price_${i}`, 12);
    const pax = str(fd, `s_pax_${i}`, 5);
    sessions.push({
      serviceId,
      date: str(fd, `s_date_${i}`, 10),
      startMin: start ?? NaN,
      pax: pax ? Math.round(Number(pax)) : undefined,
      units: Math.round(Number(str(fd, `s_units_${i}`, 3) || 1)),
      priceCents: price ? toCents(price) : null,
    });
  }
  const extras = [];
  for (let i = 0; i < MAX_EXTRAS; i++) {
    const name = str(fd, `x_name_${i}`, 120);
    if (name) extras.push({ name, qty: Math.round(Number(str(fd, `x_qty_${i}`, 4) || 1)), cents: toCents(str(fd, `x_price_${i}`, 12)) });
  }
  const depositType = str(fd, "deposit_type", 10);
  const rawDeposit = str(fd, "deposit_value", 12);
  let loaded;
  try {
    loaded = await createGroupEvent({
      business: ctx.business,
      outlet: ctx.outlet,
      kind: str(fd, "kind", 20),
      title: str(fd, "title", 120),
      company: str(fd, "company", 120),
      contact: { name: str(fd, "name", 120), phone: str(fd, "phone", 30), email: str(fd, "email", 160) },
      pax: Math.round(Number(str(fd, "pax", 6)) || 1),
      notes: str(fd, "notes", 1000),
      sessions,
      extras,
      depositType,
      depositValue: depositType === "fixed" ? toCents(rawDeposit) : Math.round(Number(rawDeposit) || 0),
      byName: ctx.user.name || ctx.user.email,
    });
  } catch (e) {
    if (e instanceof GroupEventError) back(NEW, { err: e.message });
    throw e;
  }
  const { event, money } = loaded;
  await audit(ctx, "event.created", `${event.code} ${event.title}, ${rm(money.totalCents)}`);
  let msg = money.held
    ? `Event ${event.code} is booked and its slots are reserved. Total ${rm(money.totalCents)}.`
    : `Event ${event.code} is saved. Total ${rm(money.totalCents)}, deposit ${rm(money.depositCents)}. The slots are reserved when the deposit is paid.`;
  if (str(fd, "go") === "invoice") {
    try {
      const invoice = await issueEventInvoice(event.id, ctx.business.id);
      const sent = await emailInvoiceDocument(invoice.id).catch(() => false);
      await audit(ctx, "event.invoiced", `${event.code} ${invoice.number}`);
      msg += ` Invoice ${invoice.number} is issued${sent ? " and emailed to the customer" : ""}.`;
    } catch (e) {
      if (!(e instanceof GroupEventError)) throw e;
      msg += ` The invoice could not be issued: ${e.message}`;
    }
  }
  await syncPos(ctx.business.id).catch(() => {});
  redirect(page(event.id) + ok(msg));
}

export async function issueEventInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const { event } = await own(ctx, str(fd, "id", 60));
  let invoice;
  try {
    invoice = await issueEventInvoice(event.id, ctx.business.id);
  } catch (e) {
    if (e instanceof GroupEventError) back(page(event.id), { err: e.message });
    throw e;
  }
  const sent = await emailInvoiceDocument(invoice.id).catch(() => false);
  await audit(ctx, "event.invoiced", `${event.code} ${invoice.number}`);
  back(page(event.id), { ok: `Invoice ${invoice.number} is issued${sent ? " and emailed to the customer" : ". Add an email to the customer to send it"}.` });
}

export async function emailEventInvoiceAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const { event, invoice } = await own(ctx, str(fd, "id", 60));
  if (!invoice || invoice.status === "void") back(page(event.id), { err: "Issue the invoice first." });
  const sent = await emailInvoiceDocument(invoice.id).catch(() => false);
  back(page(event.id), sent ? { ok: `Invoice ${invoice.number} was emailed to ${invoice.email}.` } : { err: "The invoice could not be emailed. Check that the customer has an email address." });
}

/** Record a deposit, a part payment or the balance. The invoice is raised first if there is none yet. */
export async function payEventAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const { event } = await own(ctx, str(fd, "id", 60));
  const method = str(fd, "method", 20);
  const amount = toCents(str(fd, "amount", 12));
  if (!(INVOICE_METHODS as readonly string[]).includes(method)) back(page(event.id), { err: "Choose how the payment was made." });
  if (amount <= 0) back(page(event.id), { err: "Enter the amount received." });
  let done;
  try {
    done = await payGroupEvent(event.id, ctx.business.id, { amountCents: amount, method });
  } catch (e) {
    if (e instanceof GroupEventError) back(page(event.id), { err: e.message });
    throw e;
  }
  await audit(ctx, "event.payment", `${event.code} ${rm(amount)} ${method}`);
  await syncPos(ctx.business.id).catch(() => {});
  const receipt = done.invoice?.email ? await emailInvoiceDocument(done.invoice.id).catch(() => false) : false;
  back(page(event.id), { ok: `${rm(amount)} recorded.${done.heldNow ? " The deposit is covered, so the slots are now reserved on the calendar." : ""} ${done.money.balanceCents > 0 ? `Balance still due: ${rm(done.money.balanceCents)}.` : "The event is paid in full and will be sent to your POS if one is connected."}${receipt ? " The updated invoice was emailed to the customer." : ""}` });
}

export async function cancelEventAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const { event } = await own(ctx, str(fd, "id", 60));
  let done;
  try {
    done = await cancelGroupEvent(event.id, ctx.business.id);
  } catch (e) {
    if (e instanceof GroupEventError) back(page(event.id), { err: e.message });
    throw e;
  }
  for (const s of done.sessions) await offerWaitlist(s.outlet_id, s.date, s.start_min, s.end_min).catch(() => {});
  await audit(ctx, "event.cancelled", `${event.code}, ${done.freed} sessions freed`);
  await syncPos(ctx.business.id).catch(() => {});
  const money =
    done.invoiceState === "voided"
      ? " Its unpaid invoice was voided."
      : done.invoiceState === "kept"
        ? ` ${rm(done.paidCents)} was already paid. Nothing was refunded: open the invoice to issue a credit note, and return the money as you agreed with the customer.`
        : "";
  back(page(event.id), { ok: `Event ${event.code} is cancelled and ${done.freed} slot${done.freed === 1 ? " is" : "s are"} free again.${money}` });
}

/** Used by the list page to open an event by its code. */
export async function findEventAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const e = await q1<{ id: string }>("SELECT id FROM group_events WHERE business_id = $1 AND upper(code) = upper($2)", [ctx.business.id, str(fd, "code", 12)]);
  if (!e) back(LIST, { err: "No event with that code." });
  redirect(page(e.id));
}
