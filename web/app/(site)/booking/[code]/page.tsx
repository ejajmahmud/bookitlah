import { PrintButton, Submit } from "@/components/client";
import { Notice, StatusBadge } from "@/components/ui";
import { rateCount, rateLimit } from "@/lib/accounts";
import { canCustomerCancel, getBookingByCode } from "@/lib/booking";
import { clientIp } from "@/lib/session";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { syncPayment } from "@/lib/payments";
import { mapsUrl } from "@/lib/public";
import { fmtDate, fmtTime, rm } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { cancelAction, payNowAction, reviewAction } from "./actions";

export const metadata = { title: "Your booking", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BookingPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Search }) {
  const { code } = await params;
  const p = await sp(searchParams);
  // Booking codes are short, so wrong guesses from one connection are limited.
  const ipKey = `lookup:${await clientIp()}`;
  if ((await rateCount(ipKey, 900)) >= 20) notFound();
  let b = await getBookingByCode(code);
  if (!b) {
    await rateLimit(ipKey, 20, 900);
    notFound();
  }
  if (b.status === "pending" || b.status === "expired") {
    // The customer may land here before the gateway's notification does.
    const pending = await q<any>("SELECT id FROM payments WHERE booking_id = $1 AND status = 'pending' AND provider_ref <> ''", [b.id]);
    for (const pay of pending) await syncPayment(pay.id);
    if (pending.length) b = (await getBookingByCode(code))!;
  }
  const live = ["confirmed", "checked_in"].includes(b.status);
  const qr = live ? await QRCode.toString(b.qr_token, { type: "svg", margin: 1, width: 220 }) : null;
  const invoice = await q1<any>("SELECT id, number FROM invoices WHERE booking_id = $1 ORDER BY created_at DESC LIMIT 1", [b.id]);
  const review = await q1<any>("SELECT rating, comment FROM reviews WHERE booking_id = $1", [b.id]);
  const balance = Math.max(0, b.price_cents - b.paid_cents);
  const visited = ["checked_in", "completed"].includes(b.status);

  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <Notice ok={p.ok} err={p.err} />
      <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="bg-blue-600 px-6 py-5 text-white">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-100">Booking {b.code}</p>
          <h1 className="mt-1 text-2xl font-extrabold">{b.outlet_name}</h1>
        </div>
        <div className="px-6 py-5">
          <div className="flex items-center justify-between">
            <StatusBadge status={b.status} />
            <span className="bk-muted text-xs">{b.resource_name}</span>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="bk-muted text-xs">Service</dt><dd className="font-semibold text-zinc-950 dark:text-white">{b.service_name}</dd></div>
            <div><dt className="bk-muted text-xs">When</dt><dd className="font-semibold text-zinc-950 dark:text-white">{fmtDate(b.date)}<br />{fmtTime(b.start_min)} to {fmtTime(b.end_min)}</dd></div>
            <div><dt className="bk-muted text-xs">Name</dt><dd className="font-semibold text-zinc-950 dark:text-white">{b.customer_name}</dd></div>
            <div><dt className="bk-muted text-xs">Total</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(b.price_cents)}</dd></div>
            <div><dt className="bk-muted text-xs">Paid</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(b.paid_cents)}</dd></div>
            <div><dt className="bk-muted text-xs">To pay at the counter</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(balance)}</dd></div>
          </dl>

          {qr ? (
            <div className="mt-6 flex flex-col items-center border-t border-dashed border-zinc-300 pt-6 dark:border-zinc-700">
              <div className="rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR ticket" role="img" />
              <p className="bk-muted mt-3 text-center text-xs">Show this code to staff when you arrive.</p>
            </div>
          ) : null}

          {b.status === "pending" ? (
            <form action={payNowAction} className="mt-6 rounded-xl bg-amber-50 p-4 dark:bg-amber-950">
              <input type="hidden" name="code" value={b.code} />
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">Pay the {rm(b.deposit_cents)} deposit to confirm. Your slot is held for 15 minutes.</p>
              <Submit className="bk-btn mt-3">Pay now</Submit>
            </form>
          ) : null}
          {b.status === "expired" ? <p className="mt-6 rounded-xl bg-zinc-100 p-4 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">The hold on this slot ran out before payment arrived. <Link className="bk-link" href={`/v/${b.outlet_slug}`}>Book again</Link>.</p> : null}

          <div className="no-print mt-6 flex flex-wrap gap-2">
            {live ? <a className="bk-btn-ghost" href={`/api/ics/booking/${b.code}`}>Add to calendar</a> : null}
            <a className="bk-btn-ghost" href={mapsUrl({ name: b.outlet_name, address: b.outlet_address, lat: b.lat, lng: b.lng })} target="_blank" rel="noopener noreferrer">Directions</a>
            {invoice ? <Link className="bk-btn-ghost" href={`/invoice/${invoice.id}`}>Invoice</Link> : null}
            {live ? <PrintButton label="Print ticket" /> : null}
          </div>

          {canCustomerCancel(b) ? (
            <form action={cancelAction} className="no-print mt-6 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <input type="hidden" name="code" value={b.code} />
              <p className="bk-muted mb-2 text-xs">Free cancellation until {b.cancel_hours} hours before your slot.</p>
              <Submit className="bk-btn-danger" confirm="Cancel this booking?">Cancel booking</Submit>
            </form>
          ) : null}

          {visited ? (
            <form id="review" action={reviewAction} className="no-print mt-6 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <input type="hidden" name="code" value={b.code} />
              <h2 className="bk-h2">{review ? "Your rating" : "How was your visit?"}</h2>
              <fieldset className="mt-3 flex gap-2">
                <legend className="sr-only">Rating</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="cursor-pointer">
                    <input type="radio" name="rating" value={n} defaultChecked={review?.rating === n} required className="peer sr-only" />
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-300 text-sm font-bold peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white dark:border-zinc-700">{n}</span>
                  </label>
                ))}
              </fieldset>
              <textarea name="comment" defaultValue={review?.comment ?? ""} maxLength={600} rows={3} placeholder="Anything to add? (optional)" aria-label="Comment" className="bk-input mt-3" />
              <Submit className="bk-btn mt-3">{review ? "Update rating" : "Send rating"}</Submit>
            </form>
          ) : null}
        </div>
      </div>
      <p className="bk-muted mt-4 text-center text-xs">Questions about this booking? Contact {b.outlet_name}{b.outlet_phone ? ` on ${b.outlet_phone}` : ""}.</p>
    </main>
  );
}
