import { balanceOf, displayStatus, type InvoiceLine, KIND_LABEL } from "@/lib/invoicing";
import { fmtDate, rm } from "@/lib/util";

const STAMP: Record<string, { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "border-emerald-600 text-emerald-700" },
  part_paid: { label: "Part paid", cls: "border-amber-600 text-amber-700" },
  unpaid: { label: "Unpaid", cls: "border-blue-600 text-blue-700" },
  overdue: { label: "Overdue", cls: "border-red-600 text-red-700" },
  void: { label: "Void", cls: "border-zinc-500 text-zinc-600" },
  credit: { label: "Credit", cls: "border-zinc-700 text-zinc-800" },
};

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-6 ${strong ? "border-t border-zinc-300 pt-2 text-base font-bold text-zinc-950" : "text-zinc-700"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * The printed face of an invoice, receipt or credit note. Always light, sized for one A4 page, and readable on a phone.
 * `inv` is a row from loadInvoice() in lib/invoicing.ts.
 */
export function InvoiceDocument({ inv }: { inv: any }) {
  const lines = (inv.lines as InvoiceLine[]) ?? [];
  const kind: string = inv.kind in KIND_LABEL ? inv.kind : "receipt";
  const credit = kind === "credit";
  const status = displayStatus(inv);
  const stamp = STAMP[status] ?? STAMP.unpaid;
  const subtotal = lines.reduce((s, l) => s + l.qty * l.cents, 0);
  const balance = balanceOf(inv);
  const seller = inv.legal_name || inv.business_name;
  const address = inv.invoice_address || inv.outlet_address;
  const voided = inv.status === "void";
  return (
    <article className="bk-doc relative mx-auto w-full max-w-[210mm] rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-900 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
        <div className="min-w-0">
          <p className="break-words text-xl font-extrabold tracking-tight text-zinc-950">{seller}</p>
          {inv.outlet_name && inv.outlet_name !== seller ? <p className="font-semibold text-zinc-700">{inv.outlet_name}</p> : null}
          {inv.reg_no ? <p className="mt-1 text-xs text-zinc-600">Registration no. {inv.reg_no}</p> : null}
          {inv.tax_no ? <p className="text-xs text-zinc-600">SST / tax no. {inv.tax_no}</p> : null}
          {address ? <p className="mt-1 max-w-xs whitespace-pre-line break-words text-xs text-zinc-600">{address}</p> : null}
          {inv.outlet_phone ? <p className="text-xs text-zinc-600">Tel {inv.outlet_phone}</p> : null}
        </div>
        <div className="shrink-0 sm:text-right print:text-right">
          <h1 className="text-2xl font-extrabold uppercase tracking-widest text-zinc-950">{KIND_LABEL[kind]}</h1>
          <p className="mt-1 break-all font-bold">{inv.number}</p>
          <span className={`mt-2 inline-block rounded-md border-2 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-widest ${stamp.cls}`}>{stamp.label}</span>
        </div>
      </div>

      <div className="mt-8 grid gap-6 border-t border-zinc-200 pt-6 sm:grid-cols-2 print:grid-cols-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">{credit ? "Credit to" : "Bill to"}</p>
          <p className="mt-1 break-words font-semibold">{inv.bill_to || "Walk-in customer"}</p>
          {inv.bill_address ? <p className="whitespace-pre-line break-words text-zinc-600">{inv.bill_address}</p> : null}
          {inv.email ? <p className="break-all text-zinc-600">{inv.email}</p> : null}
        </div>
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 sm:justify-self-end print:justify-self-end">
          <dt className="text-zinc-500">Issue date</dt>
          <dd className="font-semibold sm:text-right print:text-right">{fmtDate(inv.date)}</dd>
          {kind === "invoice" && inv.due_date ? (
            <>
              <dt className="text-zinc-500">Due date</dt>
              <dd className={`font-semibold sm:text-right print:text-right ${status === "overdue" ? "text-red-700" : ""}`}>{fmtDate(inv.due_date)}</dd>
            </>
          ) : null}
          {credit && inv.ref_number ? (
            <>
              <dt className="text-zinc-500">For invoice</dt>
              <dd className="break-all font-semibold sm:text-right print:text-right">{inv.ref_number}</dd>
            </>
          ) : null}
        </dl>
      </div>

      <table className="mt-8 w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b-2 border-zinc-900 text-left text-[11px] uppercase tracking-wide text-zinc-600">
            <th scope="col" className="py-2 pr-2 font-bold">Description</th>
            <th scope="col" className="w-10 py-2 text-right font-bold sm:w-14">Qty</th>
            <th scope="col" className="hidden w-28 py-2 text-right font-bold sm:table-cell print:table-cell">Unit price</th>
            <th scope="col" className="w-24 py-2 text-right font-bold sm:w-28">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="break-inside-avoid border-b border-zinc-200 align-top">
              <td className="break-words py-2 pr-2">{l.name}</td>
              <td className="py-2 text-right tabular-nums">{l.qty}</td>
              <td className="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{rm(l.cents)}</td>
              <td className="py-2 text-right tabular-nums">{rm(l.qty * l.cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end break-inside-avoid">
        <dl className="w-full max-w-xs space-y-1.5">
          {credit ? (
            <Row label="Total credit" value={rm(-inv.total_cents)} strong />
          ) : (
            <>
              <Row label="Subtotal" value={rm(subtotal)} />
              {inv.discount_cents > 0 ? <Row label="Discount" value={`-${rm(inv.discount_cents)}`} /> : null}
              <Row label="Total" value={rm(inv.total_cents)} strong />
              <Row label="Paid" value={rm(inv.paid_cents)} />
              {inv.credited_cents > 0 ? <Row label="Credited" value={rm(inv.credited_cents)} /> : null}
              <Row label={voided ? "Balance due (void)" : "Balance due"} value={rm(balance)} strong />
            </>
          )}
        </dl>
      </div>

      {credit ? <p className="mt-6 break-inside-avoid rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700 print:border print:border-zinc-200 print:bg-white">This credit note reduces the amount of the original invoice. It does not move any money by itself. Any refund is arranged separately.</p> : null}
      {voided ? <p className="mt-6 break-inside-avoid rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700 print:border print:border-zinc-200 print:bg-white">This invoice has been cancelled. Nothing is owed on it.</p> : null}
      {inv.notes ? (
        <div className="mt-6 break-inside-avoid">
          <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">{credit ? "Reason" : "Notes"}</p>
          <p className="mt-1 whitespace-pre-line break-words text-zinc-700">{inv.notes}</p>
        </div>
      ) : null}
      {inv.invoice_footer ? (
        <div className="mt-6 break-inside-avoid">
          <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500">Payment details</p>
          <p className="mt-1 whitespace-pre-line break-words text-zinc-700">{inv.invoice_footer}</p>
        </div>
      ) : null}

      <p className="mt-10 border-t border-zinc-200 pt-4 text-center text-[11px] text-zinc-500">Issued through BookItLah by Zylax Technologies. This is a computer-generated document and needs no signature.</p>
    </article>
  );
}

/** Print rules for pages that show one document or statement: A4 with margins, without the site or portal chrome. Mark everything else on the page `no-print`. */
export function PrintSheet() {
  return <style>{"@page{size:A4;margin:14mm}@media print{html,body{background:#fff!important}header,footer,aside{display:none!important}}"}</style>;
}
