import { Logo } from "@/components/ui";
import { PrintButton } from "@/components/client";
import { findUserByEmail } from "@/lib/accounts";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { orderByToken, orderNextUrl } from "@/lib/orders";
import { syncPayment } from "@/lib/payments";
import { PLANS } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Payment", robots: { index: false } };
export const dynamic = "force-dynamic";

const when = (d: Date | string | null) => (d ? new Date(d).toLocaleString("en-MY", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" }) : "");

export default async function BuySuccess({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  let order = await orderByToken(p.o ?? "");
  if (!order) redirect("/buy");
  // The buyer can arrive back before the gateway's own notice does, so ask the gateway directly.
  let pay = order.payment_id ? await q1<any>("SELECT * FROM payments WHERE id = $1", [order.payment_id]) : null;
  if (order.status === "pending" && pay) {
    pay = await syncPayment(pay.id);
    order = (await orderByToken(order.token))!;
  }
  const paid = order.status === "paid";
  const claimed = order.status === "claimed";
  const tries = Math.min(20, Number(p.n) || 0);
  const waiting = order.status === "pending" && pay?.status === "pending" && tries < 20;
  const user = await currentUser();
  const next = user ? `/onboarding?order=${order.token}` : orderNextUrl(order, Boolean(await findUserByEmail(order.email)));
  const plan = PLANS[order.plan as keyof typeof PLANS]?.name ?? order.plan;
  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
      {waiting ? <meta httpEquiv="refresh" content={`4;url=/buy/success?o=${order.token}&n=${tries + 1}`} /> : null}
      <div className="no-print"><Logo /></div>
      {paid || claimed ? (
        <section className="bk-card mt-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          </div>
          <h1 className="bk-h1 mt-4">Payment received</h1>
          <p className="bk-muted mt-1 text-sm">{claimed ? "Thank you. This payment is already set up on a business." : "Thank you. One step left: create your account and set up your business."}</p>
          <dl className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm">
            <div className="flex justify-between gap-3"><dt className="bk-muted">Amount paid</dt><dd className="font-bold tabular-nums">{rm(order.amount_cents)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Package</dt><dd className="font-semibold">{plan}, {order.cycle === "yearly" ? "1 year" : "1 month"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Paid on</dt><dd className="font-semibold">{when(order.paid_at)}</dd></div>
            {pay?.method ? <div className="flex justify-between gap-3"><dt className="bk-muted">Paid by</dt><dd className="font-semibold">{String(pay.method).replace(/_/g, " ")}</dd></div> : null}
            <div className="flex justify-between gap-3"><dt className="bk-muted">Reference</dt><dd className="font-semibold">{String(order.id).slice(0, 8).toUpperCase()}</dd></div>
            <div className="flex justify-between gap-3"><dt className="bk-muted">Receipt sent to</dt><dd className="break-all font-semibold">{order.email}</dd></div>
          </dl>
          <div className="no-print mt-7 flex flex-wrap justify-center gap-2">
            {claimed ? <Link href="/portal" className="bk-btn !px-6 !py-3">Open my dashboard</Link> : <Link href={next} className="bk-btn !px-6 !py-3">{user ? "Set up my business" : "Create my account"}</Link>}
            <PrintButton label="Print this receipt" />
          </div>
          {claimed ? null : <p className="bk-muted mt-5 text-xs">Your paid period starts on the day your business is set up. The same link is in your email if you want to finish later. Your numbered invoice appears in Billing once you are set up.</p>}
        </section>
      ) : waiting ? (
        <section className="bk-card mt-8 text-center" aria-live="polite">
          <h1 className="bk-h1">Confirming your payment</h1>
          <p className="bk-muted mt-2 text-sm">This usually takes a few seconds. This page checks again by itself, so there is no need to pay twice.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={`/buy/success?o=${order.token}&n=${tries + 1}`} className="bk-btn-ghost">Check again now</Link>
          </div>
        </section>
      ) : (
        <section className="bk-card mt-8 text-center">
          <h1 className="bk-h1">{pay?.status === "refund_due" ? "This payment could not be applied" : "The payment did not go through"}</h1>
          <p className="bk-muted mt-2 text-sm">{pay?.status === "refund_due" ? "The money will be returned to you. Please contact us on 012-510 9716 if you need help." : "Nothing has been charged that we can see. You can try again, and if money has left your account, contact us on 012-510 9716 before paying a second time."}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={`/buy?plan=${order.plan}&cycle=${order.cycle}`} className="bk-btn">Try again</Link>
          </div>
        </section>
      )}
    </main>
  );
}
