import { Submit } from "@/components/client";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import Link from "next/link";
import { saveInvoiceSettingsAction } from "../../invoice-actions";

export const metadata = { title: "Invoice details" };

export default async function InvoiceSettings({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "owner" });
  const b = ctx.business;
  return (
    <>
      <PageHeader title="Invoice details" sub="What appears at the top and bottom of every invoice, receipt and credit note you issue.">
        <Link href="/portal/invoices" className="bk-btn-ghost">Back to invoices</Link>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <Card className="max-w-2xl">
        <form action={saveInvoiceSettingsAction} className="space-y-4">
          <Field label="Legal business name" hint={`Leave empty to show "${b.name}".`}><input name="legal_name" maxLength={160} defaultValue={b.legal_name ?? ""} className="bk-input" placeholder="Example Sports Sdn. Bhd." /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registration number" hint="Your company or business registration number."><input name="reg_no" maxLength={60} defaultValue={b.reg_no ?? ""} className="bk-input" /></Field>
            <Field label="SST or tax number" hint="Only if you are registered."><input name="tax_no" maxLength={60} defaultValue={b.tax_no ?? ""} className="bk-input" /></Field>
          </div>
          <Field label="Invoice address" hint="Leave empty to show each outlet's own address."><textarea name="invoice_address" rows={3} maxLength={400} defaultValue={b.invoice_address ?? ""} className="bk-input" /></Field>
          <Field label="Footer note" hint="Printed at the bottom as payment details, for example your bank name and account number."><textarea name="invoice_footer" rows={4} maxLength={600} defaultValue={b.invoice_footer ?? ""} className="bk-input" placeholder={"Bank: Example Bank\nAccount name: Example Sports Sdn. Bhd.\nAccount number: 1234567890"} /></Field>
          <Field label="Payment terms (days)" hint="New invoices are due this many days after they are issued. Use 0 for due on the same day." className="max-w-48"><input name="terms" type="number" required min={0} max={365} defaultValue={b.invoice_terms_days ?? 14} className="bk-input" /></Field>
          <Submit>Save invoice details</Submit>
        </form>
      </Card>
    </>
  );
}
