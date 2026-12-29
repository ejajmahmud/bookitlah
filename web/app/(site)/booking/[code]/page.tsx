import { rentalForBooking } from "@/lib/rentals";
import { PrintButton, Submit } from "@/components/client";
import { Notice, StatusBadge } from "@/components/ui";
import { rateCount, rateLimit } from "@/lib/accounts";
import { availability, canCustomerCancel, getBookingByCode } from "@/lib/booking";
import { clientIp } from "@/lib/session";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { syncPayment } from "@/lib/payments";
import { mapsUrl } from "@/lib/public";
import { canCustomerMove, farEnough, MAX_CUSTOMER_MOVES, moveRefusalText } from "@/lib/selfservice";
import { addDays, appUrl, fmtDate, fmtTime, isDate, myNow, rm, weekdayOf } from "@/lib/util";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { cancelAction, changeTimeAction, payNowAction, reviewAction } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
  const rental = await rentalForBooking(b.id);
  const live = ["confirmed", "checked_in"].includes(b.status);
  const qr = live ? await QRCode.toString(`${appUrl()}/portal/checkin?code=${encodeURIComponent(b.qr_token)}`, { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "M" }) : null;
  const invoice = await q1<any>("SELECT id, number FROM invoices WHERE booking_id = $1 ORDER BY created_at DESC LIMIT 1", [b.id]);
  const review = await q1<any>("SELECT rating, comment FROM reviews WHERE booking_id = $1", [b.id]);
  const balance = Math.max(0, b.price_cents - b.paid_cents);
  const visited = ["checked_in", "completed"].includes(b.status);
  const over = ["completed", "cancelled", "no_show"].includes(b.status);

  // Changing the time follows the same window as free cancellation.
  const canChange = canCustomerCancel(b);
  const move = canCustomerMove(b);
  const changing = canChange && move.ok && p.change === "1";
  const today = myNow().date;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const pick = isDate(p.date) && days.includes(p.date) ? p.date : days.includes(b.date) ? b.date : today;
  let times: { start: number; end: number }[] = [];
  if (changing) {
    const outlet = await q1<any>("SELECT * FROM outlets WHERE id = $1", [b.outlet_id]);
    const business = await q1<any>("SELECT * FROM businesses WHERE id = $1", [b.business_id]);
    const service = await q1<any>("SELECT * FROM services WHERE id = $1", [b.service_id]);
    if (outlet && business && service) {
      // A moved booking keeps its own length, even if the venue has since changed the service.
      const free = await availability(outlet, { ...service, duration_min: b.end_min - b.start_min }, pick, business);
      times = free.filter((s) => farEnough(pick, s.start, b.cancel_hours) && !(pick === b.date && s.start === b.start_min));
    }
  }
  const movesLeft = Math.max(0, MAX_CUSTOMER_MOVES - (b.moved_count ?? 0));

  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6 print:max-w-none print:p-0">
      <Notice ok={p.ok} err={p.err} />
      {/* What comes out of the printer: its own black-on-white ticket, not a copy of the screen. */}
      {qr ? (
        <section className="bk-print-ticket hidden print:block" aria-hidden="true">
          <div className="bk-print-head">
            <p className="bk-print-brand">BookItLah</p>
            <p className="bk-print-kind">Booking ticket</p>
          </div>
          <h1 className="bk-print-venue">{b.outlet_name}</h1>
          {b.outlet_address ? <p className="bk-print-sub">{b.outlet_address}</p> : null}
          {b.outlet_phone ? <p className="bk-print-sub">{b.outlet_phone}</p> : null}
          <div className="bk-print-body">
            <table className="bk-print-facts">
              <tbody>
                <tr><th>Service</th><td>{b.service_name}</td></tr>
                {rental ? <tr><th>Dress</th><td>{rental.item_name}{rental.item_size ? `, size ${rental.item_size}` : ""}</td></tr> : null}
                {rental ? <tr><th>Return by</th><td>{fmtDate(rental.return_date)}</td></tr> : null}
                <tr><th>Date</th><td>{fmtDate(b.date)}</td></tr>
                <tr><th>Time</th><td>{fmtTime(b.start_min)} to {fmtTime(b.end_min)}</td></tr>
                <tr><th>Where</th><td>{b.resource_name}</td></tr>
                <tr><th>Name</th><td>{b.customer_name}</td></tr>
                <tr><th>Total</th><td>{rm(b.price_cents)}</td></tr>
                <tr><th>Paid</th><td>{rm(b.paid_cents)}</td></tr>
                <tr><th>To pay at the counter</th><td><strong>{rm(balance)}</strong></td></tr>
              </tbody>
            </table>
            <div className="bk-print-qr">
              <div dangerouslySetInnerHTML={{ __html: qr }} />
              <p className="bk-print-codelabel">Booking code</p>
              <p className="bk-print-code">{b.code}</p>
            </div>
          </div>
          <p className="bk-print-foot">Show the QR or give the booking code to staff when you arrive. Free cancellation until {b.cancel_hours} hours before your slot. Manage this booking at bookitlah.my/booking/{b.code}</p>
        </section>
      ) : null}
      <div className={`overflow-hidden rounded-3xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${qr ? "print:hidden" : ""}`}>
        <div className="bk-brand bg-blue-600 px-6 py-5 text-white">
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
            {rental ? <div><dt className="bk-muted text-xs">Dress</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rental.item_name}{rental.item_size ? `, size ${rental.item_size}` : ""}</dd></div> : null}
            {rental ? <div><dt className="bk-muted text-xs">Return by</dt><dd className="font-semibold text-zinc-950 dark:text-white">{fmtDate(rental.return_date)}{rental.deposit_cents ? <span className="bk-muted block text-xs font-normal">Refundable deposit {rm(rental.deposit_cents)}, paid at collection</span> : null}</dd></div> : null}
            <div><dt className="bk-muted text-xs">Name</dt><dd className="font-semibold text-zinc-950 dark:text-white">{b.customer_name}</dd></div>
            <div><dt className="bk-muted text-xs">Total</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(b.price_cents)}</dd></div>
            <div><dt className="bk-muted text-xs">Paid</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(b.paid_cents)}</dd></div>
            <div><dt className="bk-muted text-xs">To pay at the counter</dt><dd className="font-semibold text-zinc-950 dark:text-white">{rm(balance)}</dd></div>
          </dl>
          {b.discount_cents > 0 ? (
            <p className="mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{b.promo_code ? `Promo ${b.promo_code}` : "Discount"}: -{rm(b.discount_cents)} <span className="bk-muted font-normal">(already taken off the total)</span></p>
          ) : null}

          {qr ? (
            <div className="mt-6 flex flex-col items-center border-t border-dashed border-zinc-300 pt-6 dark:border-zinc-700">
              <div className="rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR ticket" role="img" />
              <p className="mt-4 text-center text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">Booking code</p>
              <p className="mt-1 select-all text-center text-3xl font-extrabold tracking-[0.2em] text-zinc-950 tabular-nums dark:text-white">{b.code}</p>
              <p className="bk-muted mt-2 text-center text-xs">Show the QR to staff when you arrive. If it will not scan, give them the booking code.</p>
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
            {over ? <Link className="bk-btn-ghost" href={`/v/${b.outlet_slug}`}>Book again</Link> : null}
          </div>

          {canChange ? (
            <section id="change" className="no-print mt-6 scroll-mt-24 border-t border-zinc-200 pt-5 dark:border-zinc-800">
              <h2 className="bk-h2">Change time</h2>
              {!move.ok ? (
                <p className="bk-muted mt-2 text-sm">{moveRefusalText(move.reason, b)}</p>
              ) : !changing ? (
                <>
                  <p className="bk-muted mt-2 text-sm">Move this booking to another free time, up to {b.cancel_hours} hours before your slot. You can still do this {movesLeft === 1 ? "1 more time" : `${movesLeft} more times`}.</p>
                  <Link className="bk-btn-ghost mt-3" href={`/booking/${b.code}?change=1#change`}>Choose a new time</Link>
                </>
              ) : (
                <>
                  <p className="bk-muted mt-2 text-sm">Pick a new day, then a new time. The price stays the same.</p>
                  <nav aria-label="Choose a day" className="mt-3 flex gap-2 overflow-x-auto pb-2">
                    {days.map((d) => (
                      <Link key={d} href={`/booking/${b.code}?change=1&date=${d}#change`} scroll={false} aria-current={d === pick ? "date" : undefined}
                        className={`flex min-w-[64px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-xs ${d === pick ? "border-blue-600 bg-blue-600 text-white" : "border-zinc-200 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"}`}>
                        <span className="font-semibold">{DAYS[weekdayOf(d)]}</span>
                        <span className="text-lg font-bold leading-tight">{Number(d.slice(8))}</span>
                        <span>{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-MY", { month: "short", timeZone: "UTC" })}</span>
                      </Link>
                    ))}
                  </nav>
                  {times.length ? (
                    <form action={changeTimeAction} className="mt-4">
                      <input type="hidden" name="code" value={b.code} />
                      <input type="hidden" name="date" value={pick} />
                      <fieldset className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        <legend className="mb-2 text-sm font-semibold text-zinc-950 dark:text-white">Free times on {fmtDate(pick)}</legend>
                        {times.map((s) => (
                          <label key={s.start} className="cursor-pointer">
                            <input type="radio" name="start" value={s.start} required className="peer sr-only" />
                            <span className="block rounded-xl border border-zinc-200 px-2 py-2.5 text-center text-sm font-bold peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 hover:border-zinc-400 dark:border-zinc-800">{fmtTime(s.start)}</span>
                          </label>
                        ))}
                      </fieldset>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Submit className="bk-btn">Move my booking</Submit>
                        <Link className="bk-btn-ghost" href={`/booking/${b.code}`}>Keep my current time</Link>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="mt-4 text-sm text-zinc-700 dark:text-zinc-300">No free times on {fmtDate(pick)} that can be booked {b.cancel_hours} hours ahead. Try another day.</p>
                      <Link className="bk-btn-ghost mt-3" href={`/booking/${b.code}`}>Keep my current time</Link>
                    </>
                  )}
                </>
              )}
            </section>
          ) : null}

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
      <p className="no-print bk-muted mt-4 text-center text-xs">Questions about this booking? Contact {b.outlet_name}{b.outlet_phone ? ` on ${b.outlet_phone}` : ""}.</p>
    </main>
  );
}
