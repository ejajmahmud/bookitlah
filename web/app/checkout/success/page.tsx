import { Logo } from "@/components/ui";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { syncPayment } from "@/lib/payments";
import { PLANS } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

export default async function CheckoutSuccess({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  // Older booking payment links returned here with nothing attached. Those customers belong on their own page.
  if (!p.paid) redirect("/my");
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const own = p.paid ? await q1<any>("SELECT id FROM payments WHERE id = $1 AND business_id = $2 AND purpose = 'subscription'", [p.paid, ctx.business.id]) : null;
  if (!own) redirect(ctx.business.status === "unpaid" ? "/checkout" : "/portal/billing");
  // The customer can arrive back before the gateway's own notice does, so ask the gateway directly.
  const pay = await syncPayment(own.id);
  const inv = await q1<any>("SELECT * FROM sub_invoices WHERE id = $1", [pay.sub_invoice_id]);
  const paid = pay.status === "paid" && inv?.status === "paid";
  const tries = Math.min(20, Number(p.n) || 0);
  const waiting = !paid && pay.status === "pending" && tries < 20;
  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
      {waiting ? <meta httpEquiv="refresh" content={`4;url=/checkout/success?paid=${pay.id}&n=${tries + 1}`} /> : null}
      <Logo />
      {paid ? (
        <section className="bk-card mt-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          </div>
          <h1 className="bk-h1 mt-4">Payment received</h1>
          <p className="bk-muted mt-1 text-sm">Thank you. {ctx.business.name} is now active on BookItLah.</p>
          <dl className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm">
            <div className="flex justify-between gap-3"><dt className="bk-muted">Amount paid</dt><dd className="font-bold tabular-nums">{rm(pay.amount_cents)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Package</dt><dd className="font-semibold">{PLANS[inv.plan as keyof typeof PLANS]?.name ?? inv.plan}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Paid until</dt><dd className="font-semibold">{inv.period_end}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Invoice</dt><dd className="font-semibold">{inv.number}</dd></div>
            {pay.method ? <div className="flex justify-between gap-3"><dt className="bk-muted">Paid by</dt><dd className="font-semibold">{String(pay.method).replace(/_/g, " ")}</dd></div> : null}
          </dl>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <Link href="/portal?ok=Welcome.%20Check%20your%20services%20and%20prices%2C%20then%20share%20your%20booking%20link." className="bk-btn !px-6 !py-3">Open my dashboard</Link>
            <Link href={`/checkout/receipt/${inv.id}`} className="bk-btn-ghost !px-6 !py-3">View receipt</Link>
          </div>
          <p className="bk-muted mt-5 text-xs">A receipt has been emailed to {ctx.user.email}.</p>
        </section>
      ) : waiting ? (
        <section className="bk-card mt-8 text-center" aria-live="polite">
          <h1 className="bk-h1">Confirming your payment</h1>
          <p className="bk-muted mt-2 text-sm">This usually takes a few seconds. This page checks again by itself, so there is no need to pay twice.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={`/checkout/success?paid=${pay.id}&n=${tries + 1}`} className="bk-btn-ghost">Check again now</Link>
          </div>
        </section>
      ) : (
        <section className="bk-card mt-8 text-center">
          <h1 className="bk-h1">{pay.status === "refund_due" ? "This payment could not be applied" : "The payment did not go through"}</h1>
          <p className="bk-muted mt-2 text-sm">{pay.status === "refund_due" ? "Your package changed after this payment link was made, so the money will be returned to you. Please pay the current invoice." : "Nothing has been charged that we can see. You can try again, and if money has left your account, contact us on 012-510 9716 and we will trace it."}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={ctx.business.status === "unpaid" ? "/checkout" : "/portal/billing"} className="bk-btn">Try again</Link>
          </div>
        </section>
      )}
    </main>
  );
}
