import { coverFor } from "@/lib/cover";
import { Submit } from "@/components/client";
import { Field, Notice } from "@/components/ui";
import { availability, depositFor, intervalsFor, MAX_ADVANCE_DAYS } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { DAY_NAMES, getLang, tr } from "@/lib/i18n";
import { hasFeature } from "@/lib/plans";
import { getVenue, mapsEmbed, mapsUrl } from "@/lib/public";
import { currentUser } from "@/lib/session";
import { addDays, fmtDate, fmtTime, isDate, myNow, rm, weekdayOf } from "@/lib/util";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bookAction, waitlistAction } from "@/app/(site)/v/[slug]/actions";
import { VenueJsonLd } from "@/app/(site)/v/[slug]/json-ld";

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
  const allSlots = service ? await availability(outlet, service, date, business) : [];
  // Barbershops and salons: the customer may ask for a named person, and then sees only that person's free times.
  const people = service && (outlet.category === "barber" || outlet.category === "salon")
    ? (await q<any>("SELECT id, name, kind FROM resources WHERE outlet_id = $1 AND active ORDER BY sort, name", [outlet.id])).filter((r) => !service.resource_kind || r.kind === service.resource_kind)
    : [];
  const who = people.length > 1 && people.length <= 12 ? people.find((r) => r.id === p.with) : undefined;
  const slots = who ? allSlots.filter((x) => x.free.includes(who.id)) : allSlots;
  const photos: { src: string; alt?: string }[] = Array.isArray(outlet.gallery) ? outlet.gallery.slice(0, 18) : [];
  const todayHours = ((outlet.open_hours ?? {})[String(weekdayOf(today))] ?? []) as [number, number][];
  const uniform = slots.length > 0 && slots.every((x) => x.cents === slots[0].cents && x.peak === 0);
  const PARTS = [["part_morning", 0, 720], ["part_afternoon", 720, 1020], ["part_evening", 1020, 1441]] as const;
  const user = await currentUser();
  const me = user ? await q1<any>("SELECT name, phone, email FROM users WHERE id = $1", [user.id]) : null;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const href = (over: Record<string, string>) => `/v2/v/${slug}?${new URLSearchParams({ service: service?.id ?? "", date, ...(who ? { with: who.id } : {}), ...over })}#book`;
  const exampleDeposit = service ? depositFor(outlet, slots[0]?.cents ?? service.price_cents, business) : 0;
  const growth = hasFeature(business, "growth");
  const hasPromo = !!(await q1("SELECT 1 AS x FROM promo_codes WHERE outlet_id = $1 AND active LIMIT 1", [outlet.id]));

  return (
    <main>
      <VenueJsonLd venue={venue} />
      <section className="relative bg-zinc-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {coverFor(outlet) ? <img src={coverFor(outlet)!} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" /> : null}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/55 to-zinc-950/10" />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-28 sm:px-6 sm:pb-12 sm:pt-44">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-300">{t(`cat_${outlet.category}` as any)}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">{outlet.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-200">
            {venue.rating ? <span>★ {venue.rating} ({venue.reviewCount} {t("reviews").toLowerCase()})</span> : null}
            <span>{outlet.address || outlet.area}</span>
            <a href={mapsUrl(outlet)} target="_blank" rel="noopener noreferrer" className="font-semibold text-white bk-pill">{t("directions")}</a>
            {outlet.phone ? <a href={`tel:${outlet.phone}`} className="font-semibold text-white bk-pill">{outlet.phone}</a> : null}
          </p>
          {services.length ? (
            <ul className="mt-6 flex flex-wrap gap-2 text-xs font-semibold text-white sm:text-sm">
              <li className="rounded-full bg-white px-3 py-1.5 text-zinc-950">{t("from")} {rm(Math.min(...services.map((x) => x.price_cents)))}{services.some((x) => x.per_person) ? ` ${t("per_person")}` : ""}</li>
              <li className="rounded-full border border-white/30 px-3 py-1.5">{todayHours.length ? `${t("opening_hours")}: ${todayHours.map(([o, c]) => `${fmtTime(o)} - ${fmtTime(c)}`).join(", ")}` : t("closed")}</li>
              {services.some((x) => x.per_person) ? <li className="rounded-full border border-white/30 px-3 py-1.5">{Math.min(...services.filter((x) => x.per_person).map((x) => x.min_pax))} to {Math.max(...services.filter((x) => x.per_person).map((x) => x.max_pax))} pax</li> : null}
              <li className="rounded-full border border-white/30 px-3 py-1.5">Free cancellation up to {outlet.cancel_hours} hours before</li>
            </ul>
          ) : null}
        </div>
      </section>
      {photos.length ? (
        <section aria-label={t("gallery")} className="border-b border-zinc-200 bg-zinc-950 dark:border-zinc-800">
          <ul className="mx-auto flex max-w-6xl snap-x gap-2 overflow-x-auto px-4 py-3 sm:px-6">
            {photos.map((g) => (
              <li key={g.src} className="relative h-28 w-44 shrink-0 snap-start overflow-hidden rounded-xl bg-zinc-900 sm:h-36 sm:w-56">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.src} alt={g.alt ?? ""} loading="lazy" className="h-full w-full object-cover" />
                {g.alt ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/90 to-transparent px-2.5 pb-2 pt-6 text-xs font-bold text-white">{g.alt}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div id="book" className="min-w-0 scroll-mt-24">
          <Notice ok={p.ok} err={p.err} />
          {services.length === 0 ? (
            <div className="bk-card text-sm">This venue is not taking online bookings yet.</div>
          ) : (
            <>
              <h2 className="bk-h2"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">1</span>{t("choose_service")}</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {services.map((s) => (
                  <Link key={s.id} href={href({ service: s.id })} scroll={false} aria-current={s.id === service.id}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${s.id === service.id ? "border-blue-600 bg-blue-50 shadow-md shadow-blue-600/10 dark:bg-blue-950" : "bk-lift border-zinc-200 dark:border-zinc-800"}`}>
                    <span>
                      <span className="block font-semibold text-zinc-950 dark:text-white">{s.name}</span>
                      <span className="bk-muted block text-xs">{s.duration_min} min{s.per_person ? ` · ${s.min_pax} to ${s.max_pax} pax` : ""}</span>{s.description ? <span className="bk-muted mt-1 block text-xs leading-snug">{s.description}</span> : null}
                    </span>
                    <span className="text-right font-bold text-zinc-950 dark:text-white">{rm(s.price_cents)}{s.per_person ? <span className="bk-muted block text-xs font-medium">{t("per_person")}</span> : null}{s.weekend_price_cents != null && s.weekend_price_cents !== s.price_cents ? <span className="bk-muted block text-xs font-medium">{rm(s.weekend_price_cents)} {t("weekend_note")}</span> : null}</span>
                  </Link>
                ))}
              </div>

              <h2 className="bk-h2 mt-8"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">2</span>{t("choose_day")}</h2>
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

              {people.length > 1 && people.length <= 12 ? (
                <>
                  <h2 className="bk-h2 mt-8">{t("choose_person")}</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[{ id: "", name: t("anyone") }, ...people].map((r) => {
                      const on = (who?.id ?? "") === r.id;
                      return <Link key={r.id || "any"} href={href({ with: r.id })} scroll={false} aria-current={on} className={`rounded-full border px-4 py-2 text-sm font-semibold ${on ? "border-blue-600 bg-blue-600 text-white" : "border-zinc-200 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"}`}>{r.name}</Link>;
                    })}
                  </div>
                </>
              ) : null}

              <form action={bookAction} className="mt-8">
          <input type="hidden" name="base" value="/v2" />
                {who ? <input type="hidden" name="resource" value={who.id} /> : null}
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="service" value={service.id} />
                <input type="hidden" name="date" value={date} />
                <h2 className="bk-h2"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">3</span>{t("choose_time")} <span className="bk-muted text-sm font-medium">· {fmtDate(date)}</span></h2>
                {slots.length ? (
                  <fieldset className="mt-3 space-y-4">
                    <legend className="sr-only">{t("choose_time")}</legend>
                    {uniform ? <p className="text-sm font-bold text-zinc-950 dark:text-white">{rm(slots[0].cents)} <span className="bk-muted font-medium">{service.per_person ? t("per_person") : t("per_slot")}</span></p> : null}
                    {PARTS.map(([key, from, to]) => {
                      const part = slots.filter((x) => x.start >= from && x.start < to);
                      if (!part.length) return null;
                      return (
                        <div key={key}>
                          <p className="bk-muted text-xs font-bold uppercase tracking-wide">{t(key)}</p>
                          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                            {part.map((x) => (
                              <label key={x.start} className="cursor-pointer">
                                <input type="radio" name="start" value={x.start} required className="peer sr-only" />
                                <span className="block rounded-xl border border-zinc-200 px-2 py-2.5 text-center text-sm peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 hover:border-zinc-400 dark:border-zinc-800">
                                  <span className="block font-bold">{fmtTime(x.start)}</span>
                                  {uniform ? null : <span className="block text-xs opacity-80">{rm(x.cents)}{x.peak > 0 ? ` · ${t("peak")}` : x.peak < 0 ? ` · ${t("off_peak")}` : ""}</span>}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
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
                    <h2 className="bk-h2 mt-8"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">4</span>{t("your_details")}</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {service.per_person ? (
                        <Field label={t("pax_label")} hint={`${rm(slots[0].cents)} ${t("per_person")}${uniform ? "" : ", by time"}`} className="sm:col-span-2">
                          <select name="pax" required defaultValue="" className="bk-input sm:max-w-xs">
                            <option value="" disabled>{t("pax_label")}</option>
                            {Array.from({ length: service.max_pax - service.min_pax + 1 }, (_, k) => service.min_pax + k).map((n) => <option key={n} value={n}>{n}{uniform ? ` · ${rm(slots[0].cents * n)}` : ""}</option>)}
                          </select>
                        </Field>
                      ) : null}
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
                    <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex items-center justify-between gap-3 border-t border-zinc-200 bg-white px-4 py-3 sm:static sm:mx-0 sm:justify-start sm:border-0 sm:bg-transparent sm:p-0 dark:border-zinc-800 dark:bg-zinc-950">
                      <p className="min-w-0 text-sm sm:hidden"><span className="block truncate font-bold text-zinc-950 dark:text-white">{service.name}</span><span className="bk-muted block truncate text-xs">{fmtDate(date)}{uniform ? ` · ${rm(slots[0].cents)}` : ""}</span></p>
                      <Submit className="bk-btn shrink-0 !py-3 sm:!px-8">{business.plan === "launch" ? "Confirm and pay" : exampleDeposit > 0 ? t("confirm_pay") : t("confirm")}</Submit>
                    </div>
                  </>
                ) : null}
              </form>

              {slots.length === 0 && growth && intervalsFor(outlet, date).length ? (
                <form action={waitlistAction} className="bk-card mt-6">
          <input type="hidden" name="base" value="/v2" />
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
