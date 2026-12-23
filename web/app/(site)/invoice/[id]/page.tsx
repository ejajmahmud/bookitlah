import { CopyButton, PrintButton } from "@/components/client";
import { KIND_LABEL, loadInvoice } from "@/lib/invoicing";
import { appUrl } from "@/lib/util";
import { notFound } from "next/navigation";
import { InvoiceDocument, PrintSheet } from "../../../portal/invoices/document";

export const metadata = { title: "Invoice", robots: { index: false } };
export const dynamic = "force-dynamic";

/** The public face of a document. Anyone holding its random link can read and print it; there is nothing to edit here. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) notFound();
  const inv = await loadInvoice(id);
  if (!inv) notFound();
  const what = (KIND_LABEL[inv.kind] ?? "Receipt").toLowerCase();
  return (
    <main className="bg-zinc-100 px-3 py-6 sm:px-6 sm:py-10 print:bg-white print:p-0">
      <PrintSheet />
      <div className="no-print mx-auto mb-4 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-zinc-700">Your {what} from {inv.outlet_name}</p>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={`${appUrl()}/invoice/${inv.id}`} label="Copy link" />
          <PrintButton label="Print or save as PDF" />
        </div>
      </div>
      <div className="bk-sheet">
        <InvoiceDocument inv={inv} />
      </div>
    </main>
  );
}
