import { coverFor } from "@/lib/cover";
import { bookAction, waitlistAction } from "./actions";
import { VenueJsonLd } from "./json-ld";
import { Submit } from "@/components/client";
import { Field, Notice } from "@/components/ui";
import { availability, depositFor, intervalsFor, MAX_ADVANCE_DAYS } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { DAY_NAMES, getLang, tr } from "@/lib/i18n";
import { industryOf } from "@/lib/industries";
import { hasFeature } from "@/lib/plans";
import { getVenue, mapsEmbed, mapsUrl } from "@/lib/public";
import { itemsFor } from "@/lib/rentals";
import { currentUser } from "@/lib/session";
import { addDays, fmtDate, fmtTime, isDate, myNow, rm, weekdayOf } from "@/lib/util";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Search };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const venue = await getVenue((await params).slug);
  if (!venue) return { title: "Venue not found" };
  const o = venue.outlet;
  return { title: `${o.name}${o.area ? `, ${o.area}` : ""} - book online`, description: o.description || `Book ${o.name} online. See live slots and prices.` };
}

function Step({ n, title, note, children }: { n?: number; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="v2-card p-5 sm:p-7">
      <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-extrabold tracking-tight">
        {n ? <span className="v2-num">{n}</span> : null}
        {title}
        {note ? <span className="v2-sub text-sm font-semibold">{note}</span> : null}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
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
  // Opened from the QR at the counter: a walk-in booking for today.
  const counter = p.src === "counter";
  const date = !counter && isDate(p.date) && p.date >= today && p.date <= addDays(today, MAX_ADVANCE_DAYS) ? p.date : today;
  const allSlots = service ? await availability(outlet, service, date, business) : [];
  // Barbershops and salons: the customer may ask for a named person, and then sees only that person's free times.
  const ind = industryOf(outlet);
  // A collection appointment is for one rented item, chosen here with the dates it will be out.
  const collection = service?.kind === "collection";
  const dresses = collection ? await itemsFor(outlet.id, date) : [];
  const grouped = Boolean(service && (service.per_person || service.max_pax > 1));
  const priced = services.filter((x) => x.price_cents > 0);
  const people = service && (ind as { people?: boolean }).people
    ? (await q<any>("SELECT id, name, kind FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [outlet.id])).filter((r) => !service.resource_kind || r.kind === service.resource_kind)
    : [];
  const pickPerson = people.length > 1 && people.length <= 12;
  const who = pickPerson ? people.find((r) => r.id === p.with) : undefined;
  const slots = who ? allSlots.filter((x) => x.free.includes(who.id)) : allSlots;
  const photos: { src: string; alt?: string }[] = Array.isArray(outlet.gallery) ? outlet.gallery.slice(0, 18) : [];
  const todayHours = ((outlet.open_hours ?? {})[String(weekdayOf(today))] ?? []) as [number, number][];
  const uniform = slots.length > 0 && slots.every((x) => x.cents === slots[0].cents && x.peak === 0);
  const PARTS = [["part_morning", 0, 720], ["part_afternoon", 720, 1020], ["part_evening", 1020, 1441]] as const;
  const user = await currentUser();
  const me = user ? await q1<any>("SELECT name, phone, email FROM users WHERE id = $1", [user.id]) : null;
  const days = counter ? [today] : Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const href = (over: Record<string, string>) => `/v/${slug}?${new URLSearchParams({ service: service?.id ?? "", date, ...(who ? { with: who.id } : {}), ...(counter ? { src: "counter" } : {}), ...over })}#book`;
  const exampleDeposit = service ? depositFor(outlet, slots[0]?.cents ?? service.price_cents, business) : 0;
  const growth = hasFeature(business, "growth");
  const hasPromo = !!(await q1("SELECT 1 AS x FROM promo_codes WHERE outlet_id = $1 AND active LIMIT 1", [outlet.id]));
  const perPerson = services.filter((x) => x.per_person);
  let n = 0;

  return (
    <main>
      <VenueJsonLd venue={venue} />

      {/* Photo header */}
      <section className="px-3 pt-4 sm:px-5 sm:pt-5">
        <div className="relative mx-auto max-w-[84rem] overflow-hidden rounded-[30px] bg-zinc-950 sm:rounded-[40px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverFor(outlet) ? <img src={coverFor(outlet)!} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-zinc-950/10" />
          <div className="relative mx-auto max-w-6xl px-5 pb-7 pt-5 sm:px-8 sm:pb-10 sm:pt-7">
            <Link href="/explore" className="v2-glass-dark inline-flex min-h-10 items-center gap-1.5 rounded-full pl-3 pr-4 text-sm font-bold">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 3-5 5 5 5" /></svg>
              {t("nav_explore")}
            </Link>
            <div className="mt-28 sm:mt-44">
              <p className="v2-glass-dark inline-flex rounded-full px-3 py-1.5 text-xs font-bold">{outlet.industry ? ind.label : t(`cat_${outlet.category}` as any)}</p>
              <h1 className="mt-3 text-balance text-[2.2rem] font-extrabold leading-[1.05] tracking-[-0.03em] text-white sm:text-6xl">{outlet.name}</h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-200 sm:text-base">
                {venue.rating ? <span className="mr-3 font-bold text-white">★ {venue.rating} ({venue.reviewCount} {t("reviews").toLowerCase()})</span> : null}
                {outlet.address || outlet.area}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <a href="#book" className="v2-btn !min-h-11">{t("book_now")}</a>
                <a href={mapsUrl(outlet)} target="_blank" rel="noopener noreferrer" className="v2-glass-dark inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold">{t("directions")}</a>
                {outlet.phone ? <a href={`tel:${outlet.phone}`} className="v2-glass-dark inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold">{outlet.phone}</a> : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Facts */}
      {services.length ? (
        <section className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <dl className={`grid grid-cols-2 gap-3 ${perPerson.length ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            <div className="v2-card !rounded-[22px] px-4 py-3.5">
              <dt className="v2-sub text-xs font-semibold">{t("from")}</dt>
              <dd className="mt-0.5 text-lg font-extrabold tracking-tight">{rm(priced.length ? Math.min(...priced.map((x) => x.price_cents)) : 0)}{perPerson.length ? <span className="v2-sub text-xs font-semibold"> {t("per_person")}</span> : null}</dd>
            </div>
            <div className="v2-card !rounded-[22px] px-4 py-3.5">
              <dt className="v2-sub text-xs font-semibold">{t("opening_hours")}</dt>
              <dd className="mt-0.5 text-lg font-extrabold tracking-tight">{todayHours.length ? todayHours.map(([o, c]) => `${fmtTime(o)} - ${fmtTime(c)}`).join(", ") : t("closed")}</dd>
            </div>
            {perPerson.length ? (
              <div className="v2-card !rounded-[22px] px-4 py-3.5">
                <dt className="v2-sub text-xs font-semibold">Group size</dt>
                <dd className="mt-0.5 text-lg font-extrabold tracking-tight">{Math.min(...perPerson.map((x) => x.min_pax))} to {Math.max(...perPerson.map((x) => x.max_pax))} pax</dd>
              </div>
            ) : null}
            <div className={`v2-card !rounded-[22px] px-4 py-3.5 ${perPerson.length ? "" : "col-span-2 lg:col-span-1"}`}>
              <dt className="v2-sub text-xs font-semibold">Free cancellation</dt>
              <dd className="mt-0.5 text-lg font-extrabold tracking-tight">Up to {outlet.cancel_hours} hours before</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {/* Photos */}
      {photos.length ? (
        <section aria-label={t("gallery")} className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <ul className="v2-chips !gap-3 sm:!flex-nowrap sm:!overflow-x-auto">
            {photos.map((g) => (
              <li key={g.src} className="relative h-36 w-52 shrink-0 overflow-hidden rounded-[22px] bg-zinc-900 sm:h-44 sm:w-64">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.src} alt={g.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />
                {g.alt ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/90 to-transparent px-3.5 pb-3 pt-8 text-xs font-bold text-white">{g.alt}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mx-auto grid max-w-6xl gap-5 px-4 pb-8 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div id="book" className="min-w-0 scroll-mt-28 space-y-4">
          <Notice ok={p.ok} err={p.err} />
          {services.length === 0 ? (
            <div className="v2-card p-6 text-sm font-semibold">This venue is not taking online bookings yet.</div>
          ) : (
            <>
              <Step n={++n} title={t("choose_service")}>
                <div className="grid gap-2.5">
                  {services.map((s) => (
                    <Link key={s.id} href={href({ service: s.id })} scroll={false} aria-current={s.id === service.id} className="v2-opt">
                      <span className="flex min-w-0 items-center gap-3.5">
                        <span className="v2-radio" aria-hidden="true"><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.4 3 3 6-6.4" /></svg></span>
                        <span className="min-w-0">
                          <span className="block font-extrabold tracking-tight">{s.name}</span>
                          <span className="v2-sub block text-xs font-semibold">{s.duration_min} min{s.per_person ? `, ${s.min_pax} to ${s.max_pax} pax` : s.max_pax > 1 ? `, up to ${s.max_pax} people` : ""}</span>
                          {s.description ? <span className="v2-sub mt-1 block text-xs leading-snug">{s.description}</span> : null}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-base font-extrabold tabular-nums">
                        {s.kind === "collection" && !s.price_cents ? "By dress" : rm(s.price_cents)}
                        {s.per_person ? <span className="v2-sub block text-xs font-semibold">{t("per_person")}</span> : null}
                        {s.weekend_price_cents != null && s.weekend_price_cents !== s.price_cents ? <span className="v2-sub block text-xs font-semibold">{rm(s.weekend_price_cents)} {t("weekend_note")}</span> : null}
                      </span>
                    </Link>
                  ))}
                </div>
              </Step>

              <Step n={++n} title={t("choose_day")}>
                <div className="v2-days sm:!-mx-1.5 sm:!px-1.5">
                  {days.map((d) => (
                    <Link key={d} href={href({ date: d })} scroll={false} aria-current={d === date} className="v2-day">
                      <span>{DAY_NAMES[lang][weekdayOf(d)].slice(0, 3)}</span>
                      <strong>{Number(d.slice(8))}</strong>
                      <span>{new Date(`${d}T00:00:00Z`).toLocaleDateString("en-MY", { month: "short", timeZone: "UTC" })}</span>
                    </Link>
                  ))}
                </div>
                {pickPerson ? (
                  <>
                    <h3 className="mt-6 text-sm font-extrabold">{t("choose_person")}</h3>
                    <div className="v2-chips mt-3">
                      {[{ id: "", name: t("anyone") }, ...people].map((r) => (
                        <Link key={r.id || "any"} href={href({ with: r.id })} scroll={false} aria-current={(who?.id ?? "") === r.id} className="v2-pill !bg-[var(--v2-fill)] !shadow-none aria-[current=true]:!bg-[var(--v2-ink)]">{r.name}</Link>
                      ))}
                    </div>
                  </>
                ) : null}
              </Step>

              <form action={bookAction} className="space-y-4">
                {counter ? <input type="hidden" name="src" value="counter" /> : null}
                {counter ? <p className="v2-card p-4 text-sm font-semibold">You are booking at the counter, for today. Show your ticket to the staff when you are done.</p> : null}
                {who ? <input type="hidden" name="resource" value={who.id} /> : null}
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="service" value={service.id} />
                <input type="hidden" name="date" value={date} />
                {collection ? (
                  <Step n={++n} title="Choose your dress" note={`Collect ${fmtDate(date)}`}>
                    {dresses.length ? (
                      <fieldset>
                        <legend className="sr-only">Choose your dress</legend>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {dresses.map((d: any) => (
                            <label key={d.id} className={d.free ? "cursor-pointer" : "cursor-not-allowed opacity-55"}>
                              <input type="radio" name="item" value={d.id} required disabled={!d.free} className="peer sr-only" />
                              <span className="flex h-full gap-3.5 rounded-[18px] bg-[var(--v2-fill)] p-3 ring-2 ring-transparent peer-checked:ring-blue-600 peer-focus-visible:ring-blue-400">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {d.image ? <img src={d.image} alt="" loading="lazy" className="h-28 w-20 shrink-0 rounded-[14px] object-cover" /> : <span className="flex h-28 w-20 shrink-0 items-center justify-center rounded-[14px] bg-zinc-200 px-1 text-center text-[11px] font-bold text-zinc-600" aria-hidden="true">{d.code || d.category || "Dress"}</span>}
                                <span className="min-w-0 py-0.5">
                                  <span className="block font-extrabold leading-snug tracking-tight">{d.name}</span>
                                  <span className="v2-sub block text-xs font-semibold">{[d.category, d.size ? `Size ${d.size}` : "", d.colour].filter(Boolean).join(" · ")}</span>
                                  <span className="mt-1.5 block text-base font-extrabold tabular-nums">{rm(d.fee_cents)}<span className="v2-sub text-xs font-semibold"> for {d.days} days</span></span>
                                  <span className="v2-sub block text-xs font-semibold">{d.free ? `Return by ${fmtDate(d.return_date)}${d.deposit_cents ? `. Deposit ${rm(d.deposit_cents)}, refundable` : ""}` : `Taken on these dates. Free from ${fmtDate(d.free_from)}`}</span>
                                </span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ) : (
                      <p className="v2-sub text-sm font-semibold">No dresses are listed yet. Please call the shop.</p>
                    )}
                  </Step>
                ) : null}
                <Step n={++n} title={collection ? "Choose a collection time" : t("choose_time")} note={fmtDate(date)}>
                  {slots.length ? (
                    <fieldset className="space-y-5">
                      <legend className="sr-only">{t("choose_time")}</legend>
                      {uniform && slots[0].cents > 0 ? <p className="text-base font-extrabold">{rm(slots[0].cents)} <span className="v2-sub text-sm font-semibold">{service.per_person ? t("per_person") : t("per_slot")}</span></p> : null}
                      {PARTS.map(([key, from, to]) => {
                        const part = slots.filter((x) => x.start >= from && x.start < to);
                        if (!part.length) return null;
                        return (
                          <div key={key}>
                            <p className="v2-sub text-xs font-bold uppercase tracking-wide">{t(key)}</p>
                            <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                              {part.map((x) => (
                                <label key={x.start}>
                                  <input type="radio" name="start" value={x.start} required className="sr-only" />
                                  <span className="v2-slot">
                                    <span className="block font-extrabold tabular-nums">{fmtTime(x.start)}</span>
                                    {uniform ? null : <span className="block text-xs font-semibold opacity-80">{rm(x.cents)}{x.peak > 0 ? `, ${t("peak")}` : x.peak < 0 ? `, ${t("off_peak")}` : ""}</span>}
                                  </span>
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </fieldset>
                  ) : (
                    <p className="v2-sub text-sm font-semibold">{t("none_free")}</p>
                  )}
                </Step>

                {slots.length ? (
                  <>
                    {addons.length ? (
                      <Step title={t("addons")}>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {addons.map((a) => (
                            <label key={a.id} className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-[18px] bg-[var(--v2-fill)] px-4 text-sm font-semibold">
                              <span className="flex items-center gap-3"><input type="checkbox" name="addon" value={a.id} className="h-5 w-5 accent-blue-600" /> {a.name}</span>
                              <span className="font-extrabold tabular-nums">+{rm(a.price_cents)}</span>
                            </label>
                          ))}
                        </div>
                      </Step>
                    ) : null}
                    <Step n={++n} title={t("your_details")}>
                      <div className="grid gap-4 sm:grid-cols-2">
                        {grouped ? (
                          <Field label={service.per_person ? t("pax_label") : "How many people are coming?"} hint={service.per_person ? `${rm(slots[0].cents)} ${t("per_person")}${uniform ? "" : ", by time"}` : `One price for the group, up to ${service.max_pax} people.`} className="sm:col-span-2">
                            <select name="pax" required defaultValue="" className="bk-input sm:max-w-xs">
                              <option value="" disabled>{t("pax_label")}</option>
                              {Array.from({ length: service.max_pax - service.min_pax + 1 }, (_, k) => service.min_pax + k).map((k) => <option key={k} value={k}>{k}{uniform && service.per_person ? `, ${rm(slots[0].cents * k)}` : ""}</option>)}
                            </select>
                          </Field>
                        ) : null}
                        <Field label={t("name")}><input className="bk-input" name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={me?.name ?? ""} /></Field>
                        <Field label={t("mobile")}><input className="bk-input" name="phone" type="tel" required autoComplete="tel" placeholder="012-345 6789" defaultValue={me?.phone ?? ""} /></Field>
                        <Field label={t("email")} hint={t("email_hint")} className="sm:col-span-2"><input className="bk-input" name="email" type="email" required autoComplete="email" defaultValue={me?.email ?? ""} /></Field>
                        <Field label={t("notes")} className="sm:col-span-2"><input className="bk-input" name="notes" maxLength={300} /></Field>
                        {hasPromo ? <Field label="Promo code" hint="Optional. The discount shows on your ticket."><input className="bk-input uppercase" name="promo" maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></Field> : null}
                      </div>
                      <div className="mt-5 rounded-[18px] bg-[var(--v2-fill)] p-4 text-sm font-medium">
                        {exampleDeposit > 0 ? (
                          business.plan === "launch" ? <p>Pay the full amount now by DuitNow QR or FPX to confirm your slot.</p> : <p><strong>{outlet.deposit_type === "fixed" ? rm(outlet.deposit_value * 100) : `${outlet.deposit_value}%`}</strong> {t("deposit_note")}</p>
                        ) : collection ? (
                          <p>Pay the rental fee and the refundable deposit when you collect your dress.</p>
                        ) : (
                          <p>{t("pay_counter")}</p>
                        )}
                        <p className="v2-sub mt-1 text-xs">Free cancellation up to {outlet.cancel_hours} hours before your slot.</p>
                      </div>
                    </Step>
                    <div className="v2-glass sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-full py-2 pl-5 pr-2 sm:static sm:justify-start sm:bg-transparent sm:p-0 sm:shadow-none sm:[backdrop-filter:none]">
                      <p className="min-w-0 text-sm sm:hidden"><span className="block truncate font-extrabold">{service.name}</span><span className="v2-sub block truncate text-xs font-semibold">{fmtDate(date)}{uniform && slots[0].cents > 0 ? `, ${rm(slots[0].cents)}` : ""}</span></p>
                      <Submit className="v2-btn shrink-0 sm:!min-h-[54px] sm:!px-10 sm:!text-base">{business.plan === "launch" ? "Confirm and pay" : exampleDeposit > 0 ? t("confirm_pay") : t("confirm")}</Submit>
                    </div>
                  </>
                ) : null}
              </form>

              {slots.length === 0 && growth && intervalsFor(outlet, date).length ? (
                <form action={waitlistAction} className="v2-card p-5 sm:p-7">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="service" value={service.id} />
                  <input type="hidden" name="date" value={date} />
                  <h2 className="text-xl font-extrabold tracking-tight">{t("waitlist_title")}</h2>
                  <p className="v2-sub mt-1 text-sm">{t("waitlist_sub")}</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <input className="bk-input" name="name" placeholder={t("name")} aria-label={t("name")} required />
                    <input className="bk-input" name="phone" type="tel" placeholder={t("mobile")} aria-label={t("mobile")} />
                    <input className="bk-input" name="email" type="email" placeholder={t("email")} aria-label={t("email")} />
                  </div>
                  <Submit className="v2-btn mt-4">{t("waitlist_btn")}</Submit>
                </form>
              ) : null}
            </>
          )}

          {reviews.length ? (
            <section className="v2-card p-5 sm:p-7">
              <h2 className="text-xl font-extrabold tracking-tight">{t("reviews")} <span className="v2-sub text-sm font-semibold">★ {venue.rating} ({venue.reviewCount})</span></h2>
              <ul className="v2-list mt-3">
                {reviews.map((r, i) => (
                  <li key={i} className="py-4 last:pb-0">
                    <p className="text-sm font-extrabold"><span className="text-amber-500">{"★".repeat(r.rating)}</span><span className="text-zinc-300 dark:text-zinc-700">{"★".repeat(5 - r.rating)}</span> <span className="ml-2">{r.name || "Guest"}</span></p>
                    {r.comment ? <p className="v2-sub mt-1 text-sm leading-relaxed">{r.comment}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          {outlet.description ? <div className="v2-card p-5 text-sm leading-relaxed sm:p-6">{outlet.description}</div> : null}
          <div className="v2-card p-5 sm:p-6">
            <h2 className="text-lg font-extrabold tracking-tight">{t("opening_hours")}</h2>
            <ul className="v2-list mt-2 text-sm">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const iv = ((outlet.open_hours ?? {})[String(d)] ?? []) as [number, number][];
                const now = d === weekdayOf(today);
                return (
                  <li key={d} className={`flex justify-between gap-3 py-2.5 ${now ? "font-extrabold" : "v2-sub font-medium"}`}>
                    <span>{DAY_NAMES[lang][d]}</span>
                    <span className="tabular-nums">{iv.length ? iv.map(([a, z]) => `${fmtTime(a)} - ${fmtTime(z)}`).join(", ") : t("closed")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {outlet.address || outlet.lat != null ? (
            <div className="v2-card overflow-hidden p-2.5">
              <iframe title={`Map of ${outlet.name}`} src={mapsEmbed(outlet)} loading="lazy" className="h-56 w-full rounded-[20px]" referrerPolicy="no-referrer-when-downgrade" />
              <a href={mapsUrl(outlet)} target="_blank" rel="noopener noreferrer" className="v2-btn-soft mt-2.5 w-full">{t("directions")}</a>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
