import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { q } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { addDays, fmtDate, myNow } from "@/lib/util";
import Link from "next/link";
import { createInvoiceAction } from "../../invoice-actions";
import { InvoiceLines } from "./lines";

export const metadata = { title: "New invoice" };

export default async function NewInvoice({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager" });
  const customers = await q<any>("SELECT id, name, phone, email FROM customers WHERE business_id = $1 ORDER BY last_visit_at DESC NULLS LAST, created_at DESC LIMIT 300", [ctx.business.id]);
  const today = myNow().date;
  const terms = Math.min(365, Math.max(0, Number(ctx.business.invoice_terms_days) || 0));
  const due = addDays(today, terms);
  const picked = customers.find((c) => c.id === p.customer);
  return (
    <>
      <PageHeader title="New invoice" sub={`Issued by ${ctx.outlet.name}, dated ${fmtDate(today)}. It starts unpaid.`}>
        <Link href="/portal/invoices" className="bk-btn-ghost">Back to invoices</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <form action={createInvoiceAction} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card title="Line items" sub="What you are charging for. Prices are in ringgit.">
            <InvoiceLines />
          </Card>
          <Card title="Notes" sub="Shown on the invoice under the totals.">
            <Field label="Notes for the customer"><textarea name="notes" rows={3} maxLength={1000} className="bk-input" placeholder="For example: court hire for the March league" /></Field>
          </Card>
        </div>
        <div className="space-y-5">
          <Card title="Customer">
            <div className="space-y-3">
              <Field label="Existing customer" hint="Shows your 300 most recent customers. Leave on New customer to enter someone else.">
                <select name="customer_id" defaultValue={picked?.id ?? ""} className="bk-input">
                  <option value="">New customer (fill in below)</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? `, ${c.phone}` : c.email ? `, ${c.email}` : ""}</option>)}
                </select>
              </Field>
              <fieldset className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <legend className="bk-muted px-1 text-xs font-semibold">New customer</legend>
                <Field label="Name"><input name="name" maxLength={120} autoComplete="off" className="bk-input" placeholder="Person or company name" /></Field>
                <Field label="Phone"><input name="phone" type="tel" maxLength={30} autoComplete="off" className="bk-input" placeholder="012 345 6789" /></Field>
                <Field label="Email"><input name="email" type="email" maxLength={160} autoComplete="off" className="bk-input" placeholder="accounts@example.com" /></Field>
              </fieldset>
              <Field label="Billing address" hint="Optional. Printed under the customer's name."><textarea name="bill_address" rows={3} maxLength={400} className="bk-input" /></Field>
            </div>
          </Card>
          <Card title="Payment terms">
            <Field label="Due date" hint={`Your standard terms are ${terms} ${terms === 1 ? "day" : "days"}.`}><input name="due_date" type="date" required min={today} defaultValue={due} className="bk-input" /></Field>
          </Card>
          <Submit className="bk-btn w-full">Create invoice</Submit>
        </div>
      </form>
    </>
  );
}
