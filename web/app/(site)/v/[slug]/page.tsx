import { Submit } from "@/components/client";
import { Field, Notice } from "@/components/ui";
import { availability, depositFor, intervalsFor, MAX_ADVANCE_DAYS } from "@/lib/booking";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { DAY_NAMES, getLang, tr } from "@/lib/i18n";
import { hasFeature } from "@/lib/plans";
import { getVenue, mapsEmbed, mapsUrl } from "@/lib/public";
import { currentUser } from "@/lib/session";
import { addDays, fmtDate, fmtTime, isDate, myNow, rm, weekdayOf } from "@/lib/util";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bookAction, waitlistAction } from "./actions";
import { VenueJsonLd } from "./json-ld";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Search };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const venue = await getVenue((await params).slug);
  if (!venue) return { title: "Venue not found" };
  const o = venue.outlet;
  return {
    title: `${o.name}${o.area ? `, ${o.area}` : ""} - book online`,
    description: o.description || `Book ${o.name} online. See live slots and prices.`,
    openGraph: { title: o.name, images: o.cover_image ? [o.cover_image] : [] },
  };
}

export default async function VenuePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const p = await sp(searchParams);
  const venue = await getVenue(slug);
  if (!venue) notFound();
  const { outlet, business, services, addons, reviews } = venue;
  const lang = await getLang();
  const t = tr(lang);
  const today = myNow().date;
  const service = services.find((s) => s.id === p.service) ?? services[0];
  const date = isDate(p.date) && p.date >= today && p.date <= addDays(today, MAX_ADVANCE_DAYS) ? p.date : today;
  const slots = service ? await availability(outlet, service, date, business) : [];
  const user = await currentUser();
  const me = user ? await q1<any>("SELECT name, phone, email FROM users WHERE id = $1", [user.id]) : null;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const href = (over: Record<string, string>) => `/v/${slug}?${new URLSearchParams({ service: service?.id ?? "", date, ...over })}#book`;
  const exampleDeposit = service ? depositFor(outlet, slots[0]?.cents ?? service.price_cents, business) : 0;
  const growth = hasFeature(business, "growth");
  const hasPromo = !!(await q1("SELECT 1 AS x FROM promo_codes WHERE outlet_id = $1 AND active LIMIT 1", [outlet.id]));

  return (
    <main>
      <VenueJsonLd venue={venue} />
      <section className="relative bg-zinc-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {outlet.cover_image ? <img src={outlet.cover_image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" /> : null}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-24 sm:px-6 sm:pt-36">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-300">{t(`cat_${outlet.category}` as any)}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">{outlet.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-200">
            {venue.rating ? <span>★ {venue.rating} ({venue.reviewCount} {t("reviews").toLowerCase()})</span> : null}
            <span>{outlet.address || outlet.area}</span>
            <a href={mapsUrl(outlet)} target="_blank" rel="noopener noreferrer" className="font-semibold text-white bk-pill">{t("directions")}</a>
            {outlet.phone ? <a href={`tel:${outlet.phone}`} className="font-semibold text-white bk-pill">{outlet.phone}</a> : null}
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div id="book" className="min-w-0 scroll-mt-24">
          <Notice ok={p.ok} err={p.err} />
          {services.length === 0 ? (
            <div className="bk-card text-sm">This venue is not taking online bookings yet.</div>
          ) : (
            <>
              <h2 className="bk-h2">1. {t("choose_service")}</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {services.map((s) => (
                  <Link key={s.id} href={href({ service: s.id })} scroll={false} aria-current={s.id === service.id}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${s.id === service.id ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800"}`}>
                    <span>
                      <span className="block font-semibold text-zinc-950 dark:text-white">{s.name}</span>
                      <span className="bk-muted text-xs">{s.duration_min} min</span>
                    </span>
                    <span className="font-bold text-zinc-950 dark:text-white">{rm(s.price_cents)}</span>
                  </Link>
                ))}
              </div>

              <h2 className="bk-h2 mt-8">2. {t("choose_day")}</h2>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
                {days.map((d) => (
                  <Link key={d} href={href({ date: d })} scroll={false} aria-current={d === date}
                    className={`flex min-w-[64px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-xs ${d === date ? "border-blue-600 bg-blue-600 text-white" : "border-zinc-200 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"}`}>
                    <span className="font-semibold">{DAY_NAMES[lang][weekdayOf(d)].slice(0, lang === "zh" ? 3 : 3)}</span>
                    <span className="text-lg font-bold leading-tight">{Number(d.slice(8))}</span>
                    <span>{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-MY", { month: "short", timeZone: "UTC" })}</span>
                  </Link>
                ))}
              </div>

              <form action={bookAction} className="mt-8">
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="service" value={service.id} />
                <input type="hidden" name="date" value={date} />
                <h2 className="bk-h2">3. {t("choose_time")} <span className="bk-muted text-sm font-medium">· {fmtDate(date)}</span></h2>
                {slots.length ? (
                  <fieldset className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                    <legend className="sr-only">{t("choose_time")}</legend>
                    {slots.map((s) => (
                      <label key={s.start} className="cursor-pointer">
                        <input type="radio" name="start" value={s.start} required className="peer sr-only" />
                        <span className="block rounded-xl border border-zinc-200 px-2 py-2.5 text-center text-sm peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 hover:border-zinc-400 dark:border-zinc-800">
                          <span className="block font-bold">{fmtTime(s.start)}</span>
                          <span className="block text-xs opacity-80">{rm(s.cents)}{s.peak > 0 ? ` · ${t("peak")}` : s.peak < 0 ? ` · ${t("off_peak")}` : ""}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <p className="bk-muted mt-3 text-sm">{t("none_free")}</p>
                )}

                {slots.length ? (
                  <>
                    {addons.length ? (
                      <>
                        <h2 className="bk-h2 mt-8">{t("addons")}</h2>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {addons.map((a) => (
                            <label key={a.id} className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">
                              <span className="flex items-center gap-2"><input type="checkbox" name="addon" value={a.id} /> {a.name}</span>
                              <span className="font-semibold">+{rm(a.price_cents)}</span>
                            </label>
                          ))}
                        </div>
                      </>
                    ) : null}
                    <h2 className="bk-h2 mt-8">4. {t("your_details")}</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label={t("name")}><input className="bk-input" name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={me?.name ?? ""} /></Field>
                      <Field label={t("mobile")}><input className="bk-input" name="phone" type="tel" required autoComplete="tel" placeholder="012-345 6789" defaultValue={me?.phone ?? ""} /></Field>
                      <Field label={t("email")} hint={t("email_hint")} className="sm:col-span-2"><input className="bk-input" name="email" type="email" required autoComplete="email" defaultValue={me?.email ?? ""} /></Field>
                      <Field label={t("notes")} className="sm:col-span-2"><input className="bk-input" name="notes" maxLength={300} /></Field>
                      {hasPromo ? <Field label="Promo code" hint="Optional. The discount shows on your ticket."><input className="bk-input uppercase" name="promo" maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></Field> : null}
                    </div>
                    <div className="mt-6 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      {exampleDeposit > 0 ? (
                        business.plan === "launch" ? <p>Pay the full amount now by DuitNow QR or FPX to confirm your slot.</p> : <p><strong>{outlet.deposit_type === "fixed" ? rm(outlet.deposit_value * 100) : `${outlet.deposit_value}%`}</strong> {t("deposit_note")}</p>
                      ) : (
                        <p>{t("pay_counter")}</p>
                      )}
                      <p className="bk-muted mt-1 text-xs">Free cancellation up to {outlet.cancel_hours} hours before your slot.</p>
                    </div>
                    <Submit className="bk-btn mt-4 w-full !py-3 sm:w-auto sm:!px-8">{business.plan === "launch" ? "Confirm and pay" : exampleDeposit > 0 ? t("confirm_pay") : t("confirm")}</Submit>
                  </>
                ) : null}
              </form>

              {slots.length === 0 && growth && intervalsFor(outlet, date).length ? (
                <form action={waitlistAction} className="bk-card mt-6">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="service" value={service.id} />
                  <input type="hidden" name="date" value={date} />
                  <h2 className="bk-h2">{t("waitlist_title")}</h2>
                  <p className="bk-muted mt-1 text-sm">{t("waitlist_sub")}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <input className="bk-input" name="name" placeholder={t("name")} aria-label={t("name")} required />
                    <input className="bk-input" name="phone" type="tel" placeholder={t("mobile")} aria-label={t("mobile")} />
                    <input className="bk-input" name="email" type="email" placeholder={t("email")} aria-label={t("email")} />
                  </div>
                  <Submit className="bk-btn mt-3">{t("waitlist_btn")}</Submit>
                </form>
              ) : null}
            </>
          )}

          {reviews.length ? (
            <section className="mt-12">
              <h2 className="bk-h2">{t("reviews")} · ★ {venue.rating} ({venue.reviewCount})</h2>
              <ul className="mt-4 space-y-3">
                {reviews.map((r, i) => (
                  <li key={i} className="bk-card">
                    <p className="text-sm font-bold text-zinc-950 dark:text-white">{"★".repeat(r.rating)}<span className="text-zinc-300 dark:text-zinc-700">{"★".repeat(5 - r.rating)}</span> <span className="ml-2 font-semibold">{r.name || "Guest"}</span></p>
                    {r.comment ? <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{r.comment}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5">
          {outlet.description ? <div className="bk-card text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{outlet.description}</div> : null}
          <div className="bk-card">
            <h2 className="bk-h2">{t("opening_hours")}</h2>
            <ul className="mt-3 space-y-1 text-sm">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const iv = ((outlet.open_hours ?? {})[String(d)] ?? []) as [number, number][];
                return (
                  <li key={d} className={`flex justify-between ${d === weekdayOf(today) ? "font-bold text-zinc-950 dark:text-white" : "text-zinc-700 dark:text-zinc-300"}`}>
                    <span>{DAY_NAMES[lang][d]}</span>
                    <span>{iv.length ? iv.map(([a, z]) => `${fmtTime(a)} - ${fmtTime(z)}`).join(", ") : t("closed")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {outlet.address || outlet.lat != null ? (
            <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <iframe title={`Map of ${outlet.name}`} src={mapsEmbed(outlet)} loading="lazy" className="h-56 w-full" referrerPolicy="no-referrer-when-downgrade" />
              <a href={mapsUrl(outlet)} target="_blank" rel="noopener noreferrer" className="block bg-white px-4 py-3 text-sm font-semibold text-blue-600 dark:bg-zinc-900">{t("directions")} →</a>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
