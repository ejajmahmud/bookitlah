import { PrintButton } from "@/components/client";
import { q1 } from "@/lib/db";
import { fmtDate, rm } from "@/lib/util";
import { notFound } from "next/navigation";

export const metadata = { title: "Invoice", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const inv = await q1<any>(
    `SELECT i.*, o.name AS outlet_name, o.address, o.phone, b.name AS business_name
     FROM invoices i JOIN outlets o ON o.id = i.outlet_id JOIN businesses b ON b.id = i.business_id WHERE i.id = $1`,
    [(await params).id]
  );
  if (!inv) notFound();
  const lines = inv.lines as { name: string; qty: number; cents: number }[];
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="mb-4 flex justify-end"><PrintButton label="Print or save as PDF" /></div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xl font-extrabold">{inv.outlet_name}</p>
            <p className="text-sm text-zinc-600">{inv.business_name}</p>
            <p className="mt-1 max-w-xs text-xs text-zinc-600">{inv.address}{inv.phone ? ` · ${inv.phone}` : ""}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Invoice</p>
            <p className="font-bold">{inv.number}</p>
            <p className="text-sm text-zinc-600">{fmtDate(inv.date)}</p>
          </div>
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-widest text-zinc-500">Billed to</p>
        <p className="text-sm font-semibold">{inv.bill_to || "Walk-in customer"}</p>
        <p className="text-sm text-zinc-600">{inv.email}</p>
        <table className="mt-6 w-full text-sm">
          <thead><tr className="border-b border-zinc-300 text-left text-xs uppercase tracking-wide text-zinc-500"><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Amount</th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-b border-zinc-100"><td className="py-2">{l.name}</td><td className="py-2 text-right">{l.qty}</td><td className="py-2 text-right">{rm(l.cents)}</td><td className="py-2 text-right">{rm(l.qty * l.cents)}</td></tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={3} className="pt-3 text-right font-bold">Total</td><td className="pt-3 text-right font-bold">{rm(inv.total_cents)}</td></tr>
            <tr><td colSpan={3} className="text-right text-zinc-600">Paid</td><td className="text-right text-zinc-600">{rm(inv.paid_cents)}</td></tr>
            <tr><td colSpan={3} className="text-right text-zinc-600">Balance</td><td className="text-right text-zinc-600">{rm(Math.max(0, inv.total_cents - inv.paid_cents))}</td></tr>
          </tfoot>
        </table>
        <p className="mt-8 text-xs text-zinc-500">Issued through BookItLah by Zylax Technologies. This is a computer-generated invoice.</p>
      </div>
    </main>
  );
}
