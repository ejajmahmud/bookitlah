import { PrintButton } from "@/components/client";
import { q1 } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata = { title: "Receipt" };
export const dynamic = "force-dynamic";

const day = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" }) : "");

/** The printed face of a BookItLah subscription invoice, or its receipt once paid. Only the business owner can open it. */
export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE id = $1 AND business_id = $2", [(await params).id, ctx.business.id]);
  if (!inv) notFound();
  const pay = await q1<any>("SELECT * FROM payments WHERE sub_invoice_id = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 1", [inv.id]);
  const paid = inv.status === "paid";
  const what = inv.plan === "exit" ? "Early exit fee, founding venue agreement" : inv.plan === "upgrade" ? "Package upgrade for the rest of the period" : `${PLANS[inv.plan as keyof typeof PLANS]?.name ?? inv.plan} package`;
  return (
    <main className="bg-zinc-100 px-3 py-6 sm:px-6 sm:py-10 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-4 flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-2">
        <Link href="/portal/billing" className="bk-btn-ghost">Back to Billing</Link>
        <PrintButton label="Print or save as PDF" />
      </div>
      <article className="bk-doc mx-auto w-full max-w-[210mm] rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-900 shadow-sm sm:p-10 print:rounded-none print:border-0 print:shadow-none">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
          <div>
            <p className="text-xl font-extrabold tracking-tight text-zinc-950">BookItLah</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">Zylax Technologies<br />Kuala Lumpur, Malaysia<br />support@zylax.com.my, 012-510 9716</p>
          </div>
          <div className="sm:text-right print:text-right">
            <p className="text-2xl font-extrabold tracking-tight text-zinc-950">{paid ? "Receipt" : "Invoice"}</p>
            <p className="mt-1 font-semibold">{inv.number}</p>
            <p className="text-xs text-zinc-600">Issued {day(inv.created_at)}</p>
            <p className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${paid ? "bg-emerald-100 text-emerald-800" : inv.status === "void" ? "bg-zinc-200 text-zinc-700" : "bg-amber-100 text-amber-900"}`}>{paid ? `Paid ${day(inv.paid_at)}` : inv.status === "void" ? "Void" : `Due by ${inv.due_date}`}</p>
          </div>
        </div>
        <div className="mt-8">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">Billed to</p>
          <p className="mt-1 font-bold text-zinc-950">{ctx.business.name}</p>
          <p className="text-xs text-zinc-600">{ctx.outlets[0]?.address || ctx.outlets[0]?.area || ""}</p>
        </div>
        <table className="mt-8 w-full text-left">
          <thead><tr className="border-b border-zinc-300 text-xs uppercase tracking-wide text-zinc-500"><th className="py-2 font-bold">Description</th><th className="py-2 text-right font-bold">Amount</th></tr></thead>
          <tbody>
            {inv.plan_cents > 0 || !inv.commission_cents ? (
              <tr className="border-b border-zinc-200"><td className="py-3"><span className="font-semibold">{what}</span>{inv.plan !== "exit" && inv.plan_cents > 0 ? <span className="block text-xs text-zinc-600">{inv.period_start} to {inv.period_end}</span> : null}</td><td className="py-3 text-right tabular-nums">{rm(inv.plan_cents)}</td></tr>
            ) : null}
            {inv.commission_cents ? <tr className="border-b border-zinc-200"><td className="py-3"><span className="font-semibold">Commission on online bookings</span><span className="block text-xs text-zinc-600">Earlier months, less any refund credits</span></td><td className="py-3 text-right tabular-nums">{rm(inv.commission_cents)}</td></tr> : null}
          </tbody>
          <tfoot>
            <tr><td className="pt-4 text-right font-bold">Total</td><td className="pt-4 text-right text-base font-extrabold tabular-nums text-zinc-950">{rm(inv.total_cents)}</td></tr>
            {paid ? <tr><td className="pt-1 text-right text-xs text-zinc-600">Amount paid</td><td className="pt-1 text-right text-xs tabular-nums text-zinc-600">{rm(pay?.amount_cents ?? inv.total_cents)}</td></tr> : null}
          </tfoot>
        </table>
        {paid && pay ? (
          <dl className="mt-8 grid gap-x-8 gap-y-1 text-xs text-zinc-600 sm:grid-cols-2 print:grid-cols-2">
            <div className="flex justify-between gap-3"><dt>Paid by</dt><dd className="font-semibold text-zinc-900">{pay.method ? String(pay.method).replace(/_/g, " ") : "Online payment"}</dd></div>
            <div className="flex justify-between gap-3"><dt>Payment reference</dt><dd className="break-all font-semibold text-zinc-900">{pay.provider_payment_id || pay.provider_ref || pay.id}</dd></div>
          </dl>
        ) : null}
        <p className="mt-10 border-t border-zinc-200 pt-4 text-xs text-zinc-500">This is a computer-generated document and needs no signature. Questions about this {paid ? "receipt" : "invoice"}? Contact support@zylax.com.my.</p>
      </article>
    </main>
  );
}
