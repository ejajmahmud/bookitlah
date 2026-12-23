// Insights: deterministic analysis of one outlet's own data. No AI and no external calls.
// The data is fetched once (loadInsightData), then every rule is a pure function over plain objects,
// so each rule can be tested with hand-built data and explained to the owner line by line.
import { intervalsFor } from "@/lib/booking";
import { q } from "@/lib/db";
import { hasFeature, type BusinessLike } from "@/lib/plans";
import { addDays, fmtDate, fmtTime, myNow, rm, weekdayOf } from "@/lib/util";

export type Severity = "action" | "opportunity" | "info";

export interface Insight {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  evidence: string[];
  action?: { label: string; href: string };
  /** Estimated money at stake, in sen. Used for ranking only; always an estimate. */
  valueCents?: number;
}

export interface BookingRow {
  id: string;
  customer_id: string | null;
  customer_name: string;
  service_id: string | null;
  service_name: string;
  date: string;
  start_min: number;
  end_min: number;
  status: string;
  source: string;
  price_cents: number;
  paid_cents: number;
  /** Malaysia date the booking was made. */
  created_date: string;
}

export interface ServiceRow {
  id: string;
  name: string;
  duration_min: number;
  price_cents: number;
}

export interface RuleRow {
  days: number[];
  start_min: number;
  end_min: number;
  adjust_pct: number;
  active: boolean;
}

export interface ProductRow {
  id: string;
  name: string;
  stock: number;
  low_stock_at: number;
  price_cents: number;
  /** Units sold at the counter in the last SALES_DAYS days. */
  sold: number;
}

export interface InsightData {
  today: string;
  outlet: { open_hours: unknown; gateway_active: boolean; published: boolean; description: string; cover_image: string };
  features: { peakPricing: boolean; growth: boolean };
  /** Active courts, chairs or rooms. */
  resourceCount: number;
  services: ServiceRow[];
  rules: RuleRow[];
  /** Bookings dated from HISTORY_DAYS ago up to FUTURE_DAYS ahead. */
  bookings: BookingRow[];
  products: ProductRow[];
  /** All-time completed visits and reviews for the outlet. */
  completedVisits: number;
  reviewCount: number;
}

export const HISTORY_DAYS = 84; // 12 weeks, needed to recognise a regular who has stopped coming
export const FUTURE_DAYS = 7;
export const WINDOW_DAYS = 56; // "the last 8 weeks"
export const OCCUPANCY_DAYS = 28; // "the last 4 weeks"
export const SALES_DAYS = 28;
export const MAX_INSIGHTS = 12;
/** Below this many bookings in 8 weeks the page tells the owner to come back later. */
export const MIN_BOOKINGS_FOR_INSIGHTS = 20;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const KEPT = new Set(["confirmed", "checked_in", "completed"]);
const OCCUPIED = new Set(["confirmed", "checked_in", "completed", "no_show"]);
const SOURCE_LABEL: Record<string, string> = { online: "the booking page", counter: "the counter", whatsapp: "WhatsApp", api: "the API", recurring: "repeat bookings" };

// ---------- small helpers ----------
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
function pct(v: number) {
  return `${Math.round(v * 100)}%`;
}
function n(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}
function hours(minutes: number) {
  const h = Math.round((minutes / 60) * 10) / 10;
  return `${h} ${h === 1 ? "hour" : "hours"}`;
}
function median(values: number[]) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function shortDate(date: string) {
  return fmtDate(date).replace(/,? \d{4}$/, "");
}
function inWindow(b: BookingRow, today: string, days: number) {
  return b.date >= addDays(today, -days) && b.date < today;
}
/** Open minutes on a date across one resource. */
function openMinutes(outlet: InsightData["outlet"], date: string) {
  return intervalsFor(outlet, date).reduce((s, [a, b]) => s + (b - a), 0);
}

/** The price of one resource-hour, taken from the service customers book most. */
export function referenceRate(d: InsightData): { name: string; hourlyCents: number } | null {
  const counts = new Map<string, number>();
  for (const b of d.bookings) if (b.service_id && OCCUPIED.has(b.status)) counts.set(b.service_id, (counts.get(b.service_id) ?? 0) + 1);
  const usable = d.services.filter((s) => s.price_cents > 0 && s.duration_min > 0);
  if (!usable.length) return null;
  const best = [...usable].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))[0];
  return { name: best.name, hourlyCents: Math.round((best.price_cents * 60) / best.duration_min) };
}

// ---------- occupancy by weekday and hour ----------
export interface Block {
  weekday: number;
  hour: number;
  /** Resource-minutes open and booked over the 4 weeks. */
  capacity: number;
  booked: number;
  revenueCents: number;
  /** Fill of each of the 4 weeks, oldest last; null when the venue was closed. */
  weekly: (number | null)[];
  fill: number;
}

/** Fill of every open weekday/hour block over the last 4 weeks. Closures are not subtracted from capacity. */
export function occupancyBlocks(d: InsightData): Block[] {
  type Acc = { cap: number[]; booked: number[]; revenue: number };
  const acc = new Map<string, Acc>();
  const get = (wd: number, h: number) => {
    const k = `${wd}-${h}`;
    let a = acc.get(k);
    if (!a) acc.set(k, (a = { cap: [0, 0, 0, 0], booked: [0, 0, 0, 0], revenue: 0 }));
    return a;
  };
  if (d.resourceCount <= 0) return [];
  for (let ago = 1; ago <= OCCUPANCY_DAYS; ago++) {
    const date = addDays(d.today, -ago);
    const wd = weekdayOf(date);
    const week = Math.floor((ago - 1) / 7);
    for (const [a, b] of intervalsFor(d.outlet, date)) {
      for (let h = Math.floor(a / 60); h * 60 < b; h++) {
        const open = Math.min(b, h * 60 + 60) - Math.max(a, h * 60);
        if (open > 0) get(wd, h).cap[week] += open * d.resourceCount;
      }
    }
  }
  for (const bk of d.bookings) {
    if (!OCCUPIED.has(bk.status) || !inWindow(bk, d.today, OCCUPANCY_DAYS)) continue;
    const wd = weekdayOf(bk.date);
    const week = Math.floor((daysBetween(bk.date, d.today) - 1) / 7);
    const length = Math.max(1, bk.end_min - bk.start_min);
    for (let h = Math.floor(bk.start_min / 60); h * 60 < bk.end_min; h++) {
      const a = acc.get(`${wd}-${h}`);
      if (!a) continue; // booked outside today's opening hours: ignore
      const overlap = Math.min(bk.end_min, h * 60 + 60) - Math.max(bk.start_min, h * 60);
      a.booked[week] += overlap;
      a.revenue += (bk.price_cents * overlap) / length;
    }
  }
  const out: Block[] = [];
  for (const [k, a] of acc) {
    const [wd, h] = k.split("-").map(Number);
    const capacity = a.cap.reduce((s, v) => s + v, 0);
    if (capacity <= 0) continue;
    const bookedWeeks = a.booked.map((v, i) => Math.min(v, a.cap[i]));
    const booked = bookedWeeks.reduce((s, v) => s + v, 0);
    out.push({
      weekday: wd,
      hour: h,
      capacity,
      booked,
      revenueCents: Math.round(a.revenue),
      weekly: a.cap.map((c, i) => (c > 0 ? bookedWeeks[i] / c : null)),
      fill: booked / capacity,
    });
  }
  return out.sort((x, y) => x.weekday - y.weekday || x.hour - y.hour);
}

interface Band {
  weekday: number;
  fromHour: number;
  toHour: number; // exclusive
  capacity: number;
  booked: number;
  revenueCents: number;
}

/** Join neighbouring hours of the same weekday into one band. */
function toBands(blocks: Block[]): Band[] {
  const bands: Band[] = [];
  for (const b of blocks) {
    const last = bands[bands.length - 1];
    if (last && last.weekday === b.weekday && last.toHour === b.hour) {
      last.toHour = b.hour + 1;
      last.capacity += b.capacity;
      last.booked += b.booked;
      last.revenueCents += b.revenueCents;
    } else bands.push({ weekday: b.weekday, fromHour: b.hour, toHour: b.hour + 1, capacity: b.capacity, booked: b.booked, revenueCents: b.revenueCents });
  }
  return bands;
}
function bandLabel(b: Band) {
  return `${WEEKDAYS[b.weekday]} ${fmtTime(b.fromHour * 60)} to ${fmtTime(b.toHour * 60)}`;
}
function occupiedCount(d: InsightData, days: number) {
  return d.bookings.filter((b) => OCCUPIED.has(b.status) && inWindow(b, d.today, days)).length;
}

// ---------- rule: quiet hours ----------
// Fires when: at least 20 bookings in the last 4 weeks, and a weekday/hour block is under 20% full over
// the 4 weeks as a whole AND under 20% in at least 3 of the individual weeks ("consistently").
export const QUIET_FILL = 0.2;
export const QUIET_MIN_BOOKINGS = 20;
export function quietHours(d: InsightData): Insight[] {
  if (occupiedCount(d, OCCUPANCY_DAYS) < QUIET_MIN_BOOKINGS) return [];
  const blocks = occupancyBlocks(d);
  const quiet = blocks.filter((b) => b.fill < QUIET_FILL && b.weekly.filter((w) => w !== null && w < QUIET_FILL).length >= 3);
  if (!quiet.length) return [];
  const rate = referenceRate(d);
  const totalCap = blocks.reduce((s, b) => s + b.capacity, 0);
  const avgFill = totalCap ? blocks.reduce((s, b) => s + b.booked, 0) / totalCap : 0;
  const bands = toBands(quiet).sort((a, b) => b.capacity - b.booked - (a.capacity - a.booked));
  const emptyMin = bands.reduce((s, b) => s + (b.capacity - b.booked), 0) / 4; // per week
  // Ranking value: what those hours would bring each week at the venue's own average fill, not at 100%.
  const liftMin = bands.reduce((s, b) => s + Math.max(0, avgFill * b.capacity - b.booked), 0) / 4;
  const top = bands.slice(0, 3);
  const evidence = top.map((b) => `${bandLabel(b)}: ${pct(b.booked / b.capacity)} full over the last 4 weeks, ${hours((b.capacity - b.booked) / 4)} unsold each week.`);
  if (bands.length > top.length) evidence.push(`${n(bands.length - top.length, "more quiet block")} not listed here.`);
  evidence.push(`Your average across all opening hours is ${pct(avgFill)} full.`);
  if (rate) evidence.push(`Unsold time is valued at ${rm(rate.hourlyCents)} an hour, the base price of ${rate.name}.`);
  const value = rate ? Math.round((liftMin / 60) * rate.hourlyCents) : undefined;
  return [
    {
      id: "quiet-hours",
      severity: "opportunity",
      title: `${bandLabel(top[0])} is nearly empty every week`,
      detail:
        `${hours(emptyMin)} a week go unsold in hours that stay under 20% full` +
        (rate ? `, worth up to ${rm(Math.round((emptyMin / 60) * rate.hourlyCents))} a week at the base price` : "") +
        (d.features.peakPricing
          ? ". An off-peak price for these hours can pull bookings into them."
          : ". A lower price for these hours can pull bookings into them. Off-peak pricing by the hour is part of the Pro package; a promo code works on every package."),
      evidence,
      action: d.features.peakPricing ? { label: "Add an off-peak price", href: "/portal/pricing" } : undefined,
      valueCents: value,
    },
  ];
}

// ---------- rule: peak hours without a peak price ----------
// Fires when: at least 20 bookings in the last 4 weeks, and a block is at least 85% full over the 4 weeks
// AND at least 85% full in 3 of the individual weeks, with no active price rule that raises the price there.
export const PEAK_FILL = 0.85;
export const PEAK_UPLIFT_PCT = 15;
export function peakHours(d: InsightData): Insight[] {
  if (occupiedCount(d, OCCUPANCY_DAYS) < QUIET_MIN_BOOKINGS) return [];
  const covered = (b: Block) =>
    d.rules.some((r) => r.active && r.adjust_pct > 0 && (r.days ?? []).includes(b.weekday) && r.start_min < b.hour * 60 + 60 && r.end_min > b.hour * 60);
  const peak = occupancyBlocks(d).filter((b) => b.fill >= PEAK_FILL && b.weekly.filter((w) => w !== null && w >= PEAK_FILL).length >= 3 && !covered(b));
  if (!peak.length) return [];
  const bands = toBands(peak).sort((a, b) => b.revenueCents - a.revenueCents);
  const weeklyRevenue = bands.reduce((s, b) => s + b.revenueCents, 0) / 4;
  const extra = Math.round((weeklyRevenue * PEAK_UPLIFT_PCT) / 100);
  const top = bands.slice(0, 3);
  const evidence = top.map((b) => `${bandLabel(b)}: ${pct(b.booked / b.capacity)} full over the last 4 weeks, ${rm(Math.round(b.revenueCents / 4))} a week at today's price.`);
  if (bands.length > top.length) evidence.push(`${n(bands.length - top.length, "more full block")} not listed here.`);
  evidence.push("No active peak price covers these hours.");
  return [
    {
      id: "peak-unpriced",
      severity: "opportunity",
      title: `${bandLabel(top[0])} sells out at the normal price`,
      detail:
        `Hours that are at least 85% full every week bring in ${rm(Math.round(weeklyRevenue))} a week. A peak price of +${PEAK_UPLIFT_PCT}% there would add about ${rm(extra)} a week if they stay as full.` +
        (d.features.peakPricing ? "" : " Peak pricing is part of the Pro package."),
      evidence,
      action: d.features.peakPricing ? { label: "Add a peak price", href: "/portal/pricing" } : undefined,
      valueCents: extra,
    },
  ];
}

// ---------- rule: no-show hotspots ----------
// Fires when: at least 30 past bookings and 3 no-shows in the last 8 weeks, and one weekday/time band or
// one booking source has at least 8 bookings, at least 3 no-shows, and a no-show rate at least twice the
// venue average and at least 10 points above it.
export const NOSHOW_MIN_BOOKINGS = 30;
export const NOSHOW_SEGMENT_MIN = 8;
function dayPart(startMin: number) {
  return startMin < 720 ? "mornings (before 12pm)" : startMin < 1020 ? "afternoons (12pm to 5pm)" : "evenings (from 5pm)";
}
export function noShowHotspots(d: InsightData): Insight[] {
  const past = d.bookings.filter((b) => OCCUPIED.has(b.status) && inWindow(b, d.today, WINDOW_DAYS));
  const missed = past.filter((b) => b.status === "no_show");
  if (past.length < NOSHOW_MIN_BOOKINGS || missed.length < 3) return [];
  const avg = missed.length / past.length;
  const worst = (keyOf: (b: BookingRow) => string) => {
    const seg = new Map<string, { total: number; missed: number; lost: number }>();
    for (const b of past) {
      const k = keyOf(b);
      const s = seg.get(k) ?? { total: 0, missed: 0, lost: 0 };
      s.total++;
      if (b.status === "no_show") {
        s.missed++;
        s.lost += Math.max(0, b.price_cents - b.paid_cents);
      }
      seg.set(k, s);
    }
    return [...seg.entries()]
      .map(([label, s]) => ({ label, ...s, rate: s.missed / s.total }))
      .filter((s) => s.total >= NOSHOW_SEGMENT_MIN && s.missed >= 3 && s.rate >= avg * 2 && s.rate >= avg + 0.1)
      .sort((a, b) => b.rate - a.rate)[0];
  };
  const time = worst((b) => `${WEEKDAYS[weekdayOf(b.date)]} ${dayPart(b.start_min)}`);
  const source = worst((b) => `Bookings from ${SOURCE_LABEL[b.source] ?? b.source}`);
  if (!time && !source) return [];
  const main = time ?? source!;
  const evidence: string[] = [];
  if (time) evidence.push(`${time.label}: ${time.missed} of ${n(time.total, "booking")} did not turn up (${pct(time.rate)}), ${rm(time.lost)} unpaid.`);
  if (source) evidence.push(`${source.label}: ${source.missed} of ${source.total} did not turn up (${pct(source.rate)}), ${rm(source.lost)} unpaid.`);
  evidence.push(`Venue average over the last 8 weeks: ${missed.length} of ${past.length} (${pct(avg)}).`);
  evidence.push(d.outlet.gateway_active ? "You take a deposit online, so part of each no-show is already covered." : "You do not take a deposit online, so each no-show costs the full price.");
  return [
    {
      id: "no-show-hotspot",
      severity: "action",
      title: `${main.label} have ${pct(main.rate)} no-shows, against ${pct(avg)} overall`,
      detail: d.outlet.gateway_active
        ? `${main.missed} of ${main.total} did not turn up. A higher deposit, or a call the day before for these bookings, would cut the loss.`
        : `${main.missed} of ${main.total} did not turn up. Taking a deposit online is the most direct fix: customers who have paid turn up.`,
      evidence,
      action: { label: d.outlet.gateway_active ? "Review the deposit" : "Turn on online deposits", href: "/portal/settings" },
      valueCents: Math.max(time?.lost ?? 0, source?.lost ?? 0),
    },
  ];
}

// ---------- rule: repeat no-show customers ----------
// Fires when: any customer has 2 or more no-shows in the last 8 weeks.
export function repeatNoShows(d: InsightData): Insight[] {
  const by = new Map<string, { name: string; count: number; lost: number }>();
  for (const b of d.bookings) {
    if (b.status !== "no_show" || !b.customer_id || !inWindow(b, d.today, WINDOW_DAYS)) continue;
    const c = by.get(b.customer_id) ?? { name: b.customer_name || "Unnamed customer", count: 0, lost: 0 };
    c.count++;
    c.lost += Math.max(0, b.price_cents - b.paid_cents);
    by.set(b.customer_id, c);
  }
  const repeat = [...by.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count || b.lost - a.lost);
  if (!repeat.length) return [];
  const lost = repeat.reduce((s, c) => s + c.lost, 0);
  const evidence = repeat.slice(0, 5).map((c) => `${c.name}: ${n(c.count, "no-show")} in 8 weeks, ${rm(c.lost)} unpaid.`);
  if (repeat.length > 5) evidence.push(`${n(repeat.length - 5, "more customer")} with 2 or more no-shows.`);
  return [
    {
      id: "repeat-no-shows",
      severity: "action",
      title: repeat.length === 1 ? `${repeat[0].name} has missed ${n(repeat[0].count, "booking")} in 8 weeks` : `${n(repeat.length, "customer")} missed 2 or more bookings in 8 weeks`,
      detail: `Between them ${n(repeat.reduce((s, c) => s + c.count, 0), "booking")} went unused and ${rm(lost)} was never paid. Ask for a deposit or full payment from these customers, or call them before holding the next slot.`,
      evidence,
      action: { label: "Open customers", href: "/portal/customers" },
      valueCents: lost,
    },
  ];
}

// ---------- rule: lapsed regulars ----------
// Fires when: a customer visited on at least 3 different days in the last 12 weeks, on average no more
// than 14 days apart, has not visited for 21 days or more, and has nothing booked ahead.
export const LAPSED_DAYS = 21;
export const REGULAR_GAP_DAYS = 14;
export function lapsedRegulars(d: InsightData): Insight[] {
  const by = new Map<string, { name: string; dates: Set<string>; spend: number; upcoming: boolean }>();
  for (const b of d.bookings) {
    if (!b.customer_id) continue;
    const c = by.get(b.customer_id) ?? { name: b.customer_name || "Unnamed customer", dates: new Set<string>(), spend: 0, upcoming: false };
    if (b.date >= d.today && (b.status === "pending" || KEPT.has(b.status))) c.upcoming = true;
    else if (b.date < d.today && KEPT.has(b.status)) {
      c.dates.add(b.date);
      c.spend += b.price_cents;
    }
    by.set(b.customer_id, c);
  }
  const lapsed: { name: string; visits: number; spend: number; away: number; monthly: number }[] = [];
  for (const c of by.values()) {
    if (c.upcoming || c.dates.size < 3) continue;
    const dates = [...c.dates].sort();
    const last = dates[dates.length - 1];
    const away = daysBetween(last, d.today);
    const gap = daysBetween(dates[0], last) / (dates.length - 1);
    if (away < LAPSED_DAYS || gap > REGULAR_GAP_DAYS) continue;
    // What this customer was worth in 4 weeks at their old rhythm.
    lapsed.push({ name: c.name, visits: dates.length, spend: c.spend, away, monthly: Math.round((c.spend / dates.length) * (28 / Math.max(gap, 1))) });
  }
  if (!lapsed.length) return [];
  lapsed.sort((a, b) => b.spend - a.spend);
  const monthly = lapsed.reduce((s, c) => s + c.monthly, 0);
  const evidence = lapsed.slice(0, 5).map((c) => `${c.name}: ${n(c.visits, "visit")} worth ${rm(c.spend)}, last seen ${n(c.away, "day")} ago.`);
  if (lapsed.length > 5) evidence.push(`${n(lapsed.length - 5, "more regular")} in the same position.`);
  return [
    {
      id: "lapsed-regulars",
      severity: "opportunity",
      title: lapsed.length === 1 ? `${lapsed[0].name} used to come every fortnight and has stopped` : `${n(lapsed.length, "regular")} have stopped coming`,
      detail: `They used to visit at least every 2 weeks and none has been back for 3 weeks or booked ahead. At their old rhythm they were worth about ${rm(monthly)} every 4 weeks.`,
      evidence,
      action: d.features.growth ? { label: "Send a win-back offer", href: "/portal/growth" } : { label: "Open customers", href: "/portal/customers" },
      valueCents: monthly,
    },
  ];
}

// ---------- rule: rising and falling services ----------
// Fires when: a service's bookings changed by more than 30% between the last 14 days and the 14 days
// before, with at least 6 bookings in one of the two periods.
export const TREND_CHANGE = 0.3;
export const TREND_MIN_BOOKINGS = 6;
export function serviceTrends(d: InsightData): Insight[] {
  const by = new Map<string, { name: string; now: number; before: number; price: number }>();
  for (const b of d.bookings) {
    if (!OCCUPIED.has(b.status) || !inWindow(b, d.today, 28)) continue;
    const key = b.service_id ?? `name:${b.service_name}`;
    const s = by.get(key) ?? { name: d.services.find((x) => x.id === b.service_id)?.name ?? (b.service_name || "Unnamed service"), now: 0, before: 0, price: 0 };
    if (b.date >= addDays(d.today, -14)) s.now++;
    else s.before++;
    s.price += b.price_cents;
    by.set(key, s);
  }
  const moved = [...by.values()]
    .filter((s) => Math.max(s.now, s.before) >= TREND_MIN_BOOKINGS)
    .map((s) => ({ ...s, change: s.before === 0 ? Infinity : (s.now - s.before) / s.before, avg: s.price / (s.now + s.before) }))
    .filter((s) => Math.abs(s.change) > TREND_CHANGE);
  const line = (s: (typeof moved)[number]) =>
    `${s.name}: ${n(s.now, "booking")} in the last 2 weeks, ${s.before} in the 2 weeks before` + (Number.isFinite(s.change) ? ` (${s.change > 0 ? "+" : ""}${pct(s.change)}).` : " (new).");
  const out: Insight[] = [];
  const falling = moved.filter((s) => s.change < 0).sort((a, b) => (b.before - b.now) * b.avg - (a.before - a.now) * a.avg);
  if (falling.length) {
    const lost = Math.round(falling.reduce((s, x) => s + (x.before - x.now) * x.avg, 0));
    out.push({
      id: "services-falling",
      severity: "opportunity",
      title: `${falling[0].name} bookings are down ${pct(-falling[0].change)} in 2 weeks`,
      detail: `${n(falling.length, "service")} took ${rm(lost)} less in the last 2 weeks than in the 2 weeks before. Check the price, the hours it is offered and whether its usual customers have moved to another slot.`,
      evidence: falling.slice(0, 4).map(line),
      action: { label: "Review services", href: "/portal/services" },
      valueCents: lost,
    });
  }
  const rising = moved.filter((s) => s.change > 0).sort((a, b) => b.now - b.before - (a.now - a.before));
  if (rising.length) {
    out.push({
      id: "services-rising",
      severity: "info",
      title: `${rising[0].name} is growing: ${rising[0].now} bookings, up from ${rising[0].before}`,
      detail: `${n(rising.length, "service")} gained more than 30% in 2 weeks. Make sure enough slots are open for it, and consider featuring it first on your booking page.`,
      evidence: rising.slice(0, 4).map(line),
      action: { label: "Review services", href: "/portal/services" },
      valueCents: Math.round(rising.reduce((s, x) => s + (x.now - x.before) * x.avg, 0)),
    });
  }
  return out;
}

// ---------- rule: lead time and the next 3 days ----------
// Fires when: at least 20 bookings were made in the last 8 weeks. It becomes an opportunity when the
// next 3 days hold under 70% of the booked time the same weekdays usually had at this point (measured
// from when past bookings were made), and that usual figure is at least 4 booked hours.
export const LEAD_MIN_BOOKINGS = 20;
export const PACE_BEHIND = 0.7;
export function leadTime(d: InsightData): Insight[] {
  const made = d.bookings.filter((b) => b.created_date >= addDays(d.today, -WINDOW_DAYS) && (b.status === "pending" || OCCUPIED.has(b.status)));
  if (made.length < LEAD_MIN_BOOKINGS) return [];
  const leads = made.map((b) => Math.max(0, daysBetween(b.created_date, b.date)));
  const med = median(leads);
  const sameDay = leads.filter((l) => l === 0).length / leads.length;
  let capacity = 0;
  let bookedNow = 0;
  let usual = 0;
  const first = d.bookings.reduce((m, b) => (b.date < m ? b.date : m), d.today);
  const weeks = Math.min(4, Math.max(1, Math.floor(daysBetween(first, d.today) / 7)));
  for (let offset = 1; offset <= 3; offset++) {
    const date = addDays(d.today, offset);
    capacity += openMinutes(d.outlet, date) * d.resourceCount;
    for (const b of d.bookings) {
      const len = b.end_min - b.start_min;
      if (b.date === date && (b.status === "pending" || KEPT.has(b.status))) bookedNow += len;
      for (let k = 1; k <= weeks; k++) {
        const past = addDays(date, -7 * k);
        if (b.date === past && OCCUPIED.has(b.status) && b.created_date <= addDays(past, -offset)) usual += len / weeks;
      }
    }
  }
  if (capacity <= 0) return [];
  bookedNow = Math.min(bookedNow, capacity);
  const empty = 1 - bookedNow / capacity;
  const behind = usual >= 240 && bookedNow < usual * PACE_BEHIND;
  const rate = referenceRate(d);
  const evidence = [
    `Half of your bookings are made ${med === 0 ? "on the day itself" : `${n(Math.round(med * 10) / 10, "day")} or less ahead`} (median of ${made.length} bookings in 8 weeks).`,
    `${pct(sameDay)} are made on the same day.`,
    `Next 3 days: ${hours(bookedNow)} booked out of ${hours(capacity)} open, so ${pct(empty)} is still empty.`,
    `At this point the same weekdays usually had ${hours(usual)} booked (average of the last ${n(weeks, "week")}).`,
  ];
  if (!behind) {
    return [
      {
        id: "lead-time",
        severity: "info",
        title: med === 0 ? "Most customers book on the day" : `Customers book about ${n(Math.round(med), "day")} ahead`,
        detail: `${pct(empty)} of the next 3 days is still open, which is in line with how your calendar usually looks at this point. Offers sent more than ${n(Math.max(1, Math.round(med)), "day")} ahead reach customers before they decide.`,
        evidence,
      },
    ];
  }
  const gap = usual - bookedNow;
  return [
    {
      id: "lead-time",
      severity: "opportunity",
      title: `The next 3 days are emptier than usual: ${pct(empty)} still open`,
      detail:
        `You have ${hours(bookedNow)} booked where the same weekdays usually had ${hours(usual)} by now, a gap of ${hours(gap)}` +
        (rate ? ` (about ${rm(Math.round((gap / 60) * rate.hourlyCents))})` : "") +
        (d.features.growth ? ". A slot filler offer to recent customers today can close it." : ". A message to your recent customers today can close it."),
      evidence,
      action: d.features.growth ? { label: "Send a slot filler", href: "/portal/growth" } : { label: "Open the calendar", href: "/portal/calendar" },
      valueCents: rate ? Math.round((gap / 60) * rate.hourlyCents) : undefined,
    },
  ];
}

// ---------- rule: stock that will run out ----------
// Fires when: a product sold at least 3 units in the last 28 days and, at that rate, the stock in hand
// lasts 7 days or less (including products already at zero).
export const STOCK_DAYS = 7;
export const STOCK_MIN_SOLD = 3;
export function stockRunout(d: InsightData): Insight[] {
  const risky = d.products
    .filter((p) => p.sold >= STOCK_MIN_SOLD)
    .map((p) => {
      const perDay = p.sold / SALES_DAYS;
      const daysLeft = Math.max(0, p.stock) / perDay;
      const short = Math.max(0, perDay * STOCK_DAYS - Math.max(0, p.stock));
      return { ...p, perDay, daysLeft, lost: Math.round(short * p.price_cents) };
    })
    .filter((p) => p.daysLeft <= STOCK_DAYS)
    .sort((a, b) => a.daysLeft - b.daysLeft || b.lost - a.lost);
  if (!risky.length) return [];
  const lost = risky.reduce((s, p) => s + p.lost, 0);
  const notFlagged = risky.filter((p) => p.stock > p.low_stock_at).length;
  const evidence = risky
    .slice(0, 5)
    .map((p) => `${p.name}: ${p.stock} left, ${p.sold} sold in 28 days, ${p.stock <= 0 ? "already out" : `about ${n(Math.max(1, Math.floor(p.daysLeft)), "day")} of stock`}.`);
  if (risky.length > 5) evidence.push(`${n(risky.length - 5, "more product")} in the same position.`);
  if (notFlagged) evidence.push(`${n(notFlagged, "of these is", "of these are")} still above the low-stock level, so the inventory page does not flag ${notFlagged === 1 ? "it" : "them"} yet.`);
  return [
    {
      id: "stock-runout",
      severity: "action",
      title: risky[0].stock <= 0 ? `${risky[0].name} is sold out and was selling ${risky[0].sold} a month` : `${risky[0].name} runs out in about ${n(Math.max(1, Math.floor(risky[0].daysLeft)), "day")}`,
      detail: `${n(risky.length, "product")} will not last the next 7 days at the rate ${risky.length === 1 ? "it has" : "they have"} sold over the last 28 days. Without a reorder that is about ${rm(lost)} of counter sales missed this week.`,
      evidence,
      action: { label: "Open inventory", href: "/portal/inventory" },
      valueCents: lost,
    },
  ];
}

// ---------- rule: revenue concentration ----------
// Fires when: at least 20 kept bookings in the last 8 weeks and one customer (among at least 5) or one
// service (among at least 3 active services) accounts for more than 40% of booking revenue.
export const CONCENTRATION = 0.4;
export function revenueConcentration(d: InsightData): Insight[] {
  const kept = d.bookings.filter((b) => KEPT.has(b.status) && inWindow(b, d.today, WINDOW_DAYS));
  const total = kept.reduce((s, b) => s + b.price_cents, 0);
  if (kept.length < 20 || total <= 0) return [];
  const top = (keyOf: (b: BookingRow) => string | null, nameOf: (b: BookingRow) => string) => {
    const m = new Map<string, { name: string; cents: number; count: number }>();
    for (const b of kept) {
      const k = keyOf(b);
      if (!k) continue;
      const e = m.get(k) ?? { name: nameOf(b), cents: 0, count: 0 };
      e.cents += b.price_cents;
      e.count++;
      m.set(k, e);
    }
    const sorted = [...m.values()].sort((a, b) => b.cents - a.cents);
    return { size: m.size, first: sorted[0], second: sorted[1] };
  };
  const out: Insight[] = [];
  const c = top((b) => b.customer_id, (b) => b.customer_name || "Unnamed customer");
  if (c.first && c.size >= 5 && c.first.cents / total > CONCENTRATION) {
    out.push({
      id: "concentration-customer",
      severity: "info",
      title: `${c.first.name} is ${pct(c.first.cents / total)} of your booking revenue`,
      detail: `One customer paid for ${rm(c.first.cents)} of the ${rm(total)} booked in the last 8 weeks. If they leave, that goes with them, so it is worth knowing them personally and widening the base.`,
      evidence: [
        `${c.first.name}: ${n(c.first.count, "booking")}, ${rm(c.first.cents)}.`,
        ...(c.second ? [`Next largest customer: ${c.second.name}, ${rm(c.second.cents)} (${pct(c.second.cents / total)}).`] : []),
        `${n(c.size, "customer")} booked in the last 8 weeks.`,
      ],
      action: { label: "Open customers", href: "/portal/customers" },
      valueCents: c.first.cents,
    });
  }
  const s = top((b) => b.service_id ?? (b.service_name ? `name:${b.service_name}` : null), (b) => d.services.find((x) => x.id === b.service_id)?.name ?? b.service_name);
  if (s.first && d.services.length >= 3 && s.first.cents / total > CONCENTRATION) {
    out.push({
      id: "concentration-service",
      severity: "info",
      title: `${s.first.name} brings in ${pct(s.first.cents / total)} of your booking revenue`,
      detail: `${rm(s.first.cents)} of the ${rm(total)} booked in the last 8 weeks came from one of your ${d.services.length} services. The others are barely selling, so either promote them or simplify the menu.`,
      evidence: [
        `${s.first.name}: ${n(s.first.count, "booking")}, ${rm(s.first.cents)}.`,
        ...(s.second ? [`Next: ${s.second.name}, ${rm(s.second.cents)} (${pct(s.second.cents / total)}).`] : []),
      ],
      action: { label: "Review services", href: "/portal/services" },
      valueCents: s.first.cents,
    });
  }
  return out;
}

// ---------- rule: unpaid balances ----------
// Fires when: any confirmed, checked-in or completed booking dated in the last 30 days (before today)
// still has price_cents above paid_cents.
export const UNPAID_DAYS = 30;
export function unpaidBalances(d: InsightData): Insight[] {
  const owing = d.bookings
    .filter((b) => KEPT.has(b.status) && inWindow(b, d.today, UNPAID_DAYS) && b.price_cents > b.paid_cents)
    .map((b) => ({ ...b, owed: b.price_cents - b.paid_cents }))
    .sort((a, b) => b.owed - a.owed);
  if (!owing.length) return [];
  const total = owing.reduce((s, b) => s + b.owed, 0);
  const oldest = owing.reduce((m, b) => (b.date < m ? b.date : m), owing[0].date);
  return [
    {
      id: "unpaid-balances",
      severity: "action",
      title: `${rm(total)} is still owed on ${n(owing.length, "past booking")}`,
      detail: `These visits in the last 30 days happened, or were held, without being paid in full. The oldest is from ${shortDate(oldest)}. Collect at the counter or record the payment if it was taken in cash.`,
      evidence: owing.slice(0, 4).map((b) => `${b.customer_name || "Walk-in"}, ${shortDate(b.date)} ${fmtTime(b.start_min)}: ${rm(b.owed)} owed of ${rm(b.price_cents)}.`),
      action: { label: "Open bookings", href: "/portal/bookings" },
      valueCents: total,
    },
  ];
}

// ---------- rule: setup gaps that cost money ----------
// Fires when: online payment is not connected; the booking page is not published; the description is
// empty or the cover is still a stock photo (path under /images/); or there are no reviews after 20
// completed visits.
export const REVIEWS_AFTER_VISITS = 20;
export function setupGaps(d: InsightData): Insight[] {
  const out: Insight[] = [];
  const recent = d.bookings.filter((b) => inWindow(b, d.today, WINDOW_DAYS));
  const missed = recent.filter((b) => b.status === "no_show");
  const missedCents = missed.reduce((s, b) => s + Math.max(0, b.price_cents - b.paid_cents), 0);
  const online = recent.filter((b) => b.source === "online" && OCCUPIED.has(b.status)).length;
  if (!d.outlet.gateway_active) {
    out.push({
      id: "setup-payments",
      severity: "action",
      title: "Online payment is not connected",
      detail: `Every booking is held without a deposit. In the last 8 weeks ${n(missed.length, "booking")} ended as a no-show with ${rm(missedCents)} unpaid, and ${n(online, "booking")} came through the booking page with nothing collected up front.`,
      evidence: [`No-shows in 8 weeks: ${missed.length}, ${rm(missedCents)} unpaid.`, `Bookings from the booking page in 8 weeks: ${online}.`, "Deposits by DuitNow QR and FPX go straight into your own HitPay account."],
      action: { label: "Connect HitPay", href: "/portal/settings" },
      valueCents: missedCents || undefined,
    });
  }
  if (!d.outlet.published) {
    out.push({
      id: "setup-unpublished",
      severity: "action",
      title: "Your booking page is not published",
      detail: `Customers cannot find or book you online. ${online === 0 ? "None" : online} of your ${n(recent.filter((b) => OCCUPIED.has(b.status)).length, "booking")} in the last 8 weeks came from the booking page.`,
      evidence: [`${n(d.services.length, "service")} and ${n(d.resourceCount, "bookable unit")} are set up and ready to show.`],
      action: { label: "Publish in settings", href: "/portal/settings" },
    });
  }
  const noDescription = !String(d.outlet.description ?? "").trim();
  const stockCover = !d.outlet.cover_image || String(d.outlet.cover_image).startsWith("/images/");
  if (noDescription || stockCover) {
    const missing = [noDescription ? "a description" : "", stockCover ? "your own cover photo" : ""].filter(Boolean).join(" and ");
    out.push({
      id: "setup-profile",
      severity: "opportunity",
      title: `Your booking page is missing ${missing}`,
      detail: `Visitors decide in a few seconds whether a venue looks real. ${online} of your bookings in the last 8 weeks came from the page as it is now.`,
      evidence: [noDescription ? "Description: empty." : "Description: written.", stockCover ? "Cover photo: still the stock picture every new venue starts with." : "Cover photo: your own."],
      action: { label: "Edit the page", href: "/portal/settings" },
    });
  }
  if (d.reviewCount === 0 && d.completedVisits >= REVIEWS_AFTER_VISITS) {
    out.push({
      id: "setup-reviews",
      severity: "opportunity",
      title: `${d.completedVisits} completed visits and no reviews yet`,
      detail: `Not one of ${d.completedVisits} finished visits has left a review, so new visitors see an unrated venue. Ask your next few regulars directly${d.features.growth ? "; review requests after each visit are sent for you once WhatsApp or email reaches the customer" : ""}.`,
      evidence: [`Completed visits: ${d.completedVisits}.`, "Reviews: 0."],
      action: d.features.growth ? { label: "Open fill and win back", href: "/portal/growth" } : { label: "Open settings", href: "/portal/settings" },
    });
  }
  return out;
}

// ---------- ranking ----------
export const RULES: ((d: InsightData) => Insight[])[] = [
  unpaidBalances,
  stockRunout,
  noShowHotspots,
  repeatNoShows,
  quietHours,
  peakHours,
  lapsedRegulars,
  serviceTrends,
  leadTime,
  revenueConcentration,
  setupGaps,
];
const SEVERITY_RANK: Record<Severity, number> = { action: 0, opportunity: 1, info: 2 };

/** Severity first, then the money at stake. Capped at MAX_INSIGHTS. */
export function rankInsights(list: Insight[]): Insight[] {
  return [...list].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || (b.valueCents ?? -1) - (a.valueCents ?? -1)).slice(0, MAX_INSIGHTS);
}

export function insightsFromData(d: InsightData): Insight[] {
  return rankInsights(RULES.flatMap((rule) => rule(d)));
}

/** How much history the venue has, for the "not enough data yet" message. */
export function readiness(d: InsightData) {
  const bookings = d.bookings.filter((b) => OCCUPIED.has(b.status) && inWindow(b, d.today, WINDOW_DAYS)).length;
  return { bookings, needed: MIN_BOOKINGS_FOR_INSIGHTS, ready: bookings >= MIN_BOOKINGS_FOR_INSIGHTS };
}

// ---------- forecast ----------
export type Pace = "ahead" | "on_track" | "behind" | "unknown";
export interface ForecastDay {
  date: string;
  weekday: number;
  /** Average bookings on this weekday over the last 4 weeks. */
  expected: number;
  /** Average bookings those weekdays already had this many days ahead. */
  usualByNow: number;
  /** Bookings confirmed for the date so far. */
  confirmed: number;
  pace: Pace;
}

type ForecastBooking = Pick<BookingRow, "date" | "status" | "created_date">;

/**
 * The next 7 days from tomorrow. "expected" is a plain average of the same weekday over the last 4 weeks
 * (fewer when the venue is newer); pace compares bookings confirmed now with what those weekdays had the
 * same number of days ahead. Pace is "unknown" under 10 bookings of history. Not a precise prediction.
 */
export function forecastFromBookings(today: string, bookings: ForecastBooking[]): ForecastDay[] {
  const history = bookings.filter((b) => OCCUPIED.has(b.status) && b.date < today && b.date >= addDays(today, -OCCUPANCY_DAYS));
  const first = history.reduce((m, b) => (b.date < m ? b.date : m), today);
  const out: ForecastDay[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const date = addDays(today, offset);
    let weeks = 0;
    let total = 0;
    let byNow = 0;
    for (let k = 1; k <= 5; k++) {
      const past = addDays(date, -7 * k);
      if (past >= today || past < addDays(today, -OCCUPANCY_DAYS) || past < first) continue;
      weeks++;
      for (const b of history) {
        if (b.date !== past) continue;
        total++;
        if (b.created_date <= addDays(past, -offset)) byNow++;
      }
    }
    const expected = weeks ? total / weeks : 0;
    const usualByNow = weeks ? byNow / weeks : 0;
    const confirmed = bookings.filter((b) => b.date === date && (b.status === "confirmed" || b.status === "checked_in")).length;
    const margin = Math.max(1, usualByNow * 0.2);
    const pace: Pace = history.length < 10 || weeks === 0 ? "unknown" : confirmed - usualByNow >= margin ? "ahead" : usualByNow - confirmed >= margin ? "behind" : "on_track";
    out.push({ date, weekday: weekdayOf(date), expected: Math.round(expected * 10) / 10, usualByNow: Math.round(usualByNow * 10) / 10, confirmed, pace });
  }
  return out;
}

// ---------- data access (the only part that touches the database) ----------
const BOOKING_LIMIT = 20_000;

function toBookingRow(r: any): BookingRow {
  return {
    id: r.id,
    customer_id: r.customer_id ?? null,
    customer_name: r.customer_name ?? "",
    service_id: r.service_id ?? null,
    service_name: r.service_name ?? "",
    date: r.date,
    start_min: Number(r.start_min),
    end_min: Number(r.end_min),
    status: r.status,
    source: r.source,
    price_cents: Number(r.price_cents),
    paid_cents: Number(r.paid_cents),
    created_date: myNow(new Date(r.created_at)).date,
  };
}

function assertOwned(business: { id: string }, outlet: { id: string; business_id: string }) {
  if (!business?.id || outlet?.business_id !== business.id) throw new Error("Outlet does not belong to this business");
}

/** Everything the rules need, in six bounded queries scoped to one outlet of one business. */
export async function loadInsightData(business: BusinessLike & { id: string }, outlet: any, today = myNow().date): Promise<InsightData> {
  assertOwned(business, outlet);
  const [bookings, services, resources, rules, products, counts] = await Promise.all([
    q<any>(
      `SELECT b.id, b.customer_id, c.name AS customer_name, b.service_id, b.service_name, b.date, b.start_min, b.end_min,
              b.status, b.source, b.price_cents, b.paid_cents, b.created_at
       FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id AND c.business_id = b.business_id
       WHERE b.outlet_id = $1 AND b.business_id = $2 AND b.date BETWEEN $3 AND $4
       ORDER BY b.date DESC LIMIT ${BOOKING_LIMIT}`,
      [outlet.id, business.id, addDays(today, -HISTORY_DAYS), addDays(today, FUTURE_DAYS)]
    ),
    q<any>("SELECT id, name, duration_min, price_cents FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name LIMIT 200", [outlet.id]),
    q<any>("SELECT COUNT(*)::int AS c FROM resources WHERE outlet_id = $1 AND active", [outlet.id]),
    q<any>("SELECT days, start_min, end_min, adjust_pct, active FROM price_rules WHERE outlet_id = $1 AND active LIMIT 200", [outlet.id]),
    q<any>(
      `SELECT p.id, p.name, p.stock, p.low_stock_at, p.price_cents,
              COALESCE((SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id = i.order_id
                        WHERE i.kind = 'product' AND i.ref_id = p.id AND o.outlet_id = $1 AND o.business_id = $2 AND o.date >= $3 AND o.status = 'paid'), 0)::int AS sold
       FROM products p WHERE p.outlet_id = $1 AND p.active ORDER BY p.name LIMIT 500`,
      [outlet.id, business.id, addDays(today, -SALES_DAYS)]
    ),
    q<any>(
      `SELECT (SELECT COUNT(*)::int FROM bookings WHERE outlet_id = $1 AND business_id = $2 AND status = 'completed') AS completed,
              (SELECT COUNT(*)::int FROM reviews WHERE outlet_id = $1) AS reviews`,
      [outlet.id, business.id]
    ),
  ]);
  return {
    today,
    outlet: { open_hours: outlet.open_hours, gateway_active: Boolean(outlet.gateway_active), published: Boolean(outlet.published), description: outlet.description ?? "", cover_image: outlet.cover_image ?? "" },
    features: { peakPricing: hasFeature(business, "peak_pricing"), growth: hasFeature(business, "growth") },
    resourceCount: resources[0]?.c ?? 0,
    services: services.map((s) => ({ id: s.id, name: s.name, duration_min: Number(s.duration_min), price_cents: Number(s.price_cents) })),
    rules: rules.map((r) => ({ days: Array.isArray(r.days) ? r.days.map(Number) : [], start_min: Number(r.start_min), end_min: Number(r.end_min), adjust_pct: Number(r.adjust_pct), active: Boolean(r.active) })),
    bookings: bookings.map(toBookingRow),
    products: products.map((p) => ({ id: p.id, name: p.name, stock: Number(p.stock), low_stock_at: Number(p.low_stock_at), price_cents: Number(p.price_cents), sold: Number(p.sold) })),
    completedVisits: counts[0]?.completed ?? 0,
    reviewCount: counts[0]?.reviews ?? 0,
  };
}

/** Ranked insights for one outlet: at most 12, most urgent and most valuable first. */
export async function buildInsights(business: BusinessLike & { id: string }, outlet: any): Promise<Insight[]> {
  return insightsFromData(await loadInsightData(business, outlet));
}

/** The single most valuable insight, for the dashboard. Null when nothing fires. */
export async function topInsight(business: BusinessLike & { id: string }, outlet: any): Promise<Insight | null> {
  return (await buildInsights(business, outlet))[0] ?? null;
}

/** Forecast of the next 7 days for one outlet. See forecastFromBookings for what the numbers mean. */
export async function forecastWeek(outlet: { id: string }): Promise<ForecastDay[]> {
  const today = myNow().date;
  const rows = await q<any>(
    `SELECT date, status, created_at FROM bookings WHERE outlet_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date DESC LIMIT ${BOOKING_LIMIT}`,
    [outlet.id, addDays(today, -OCCUPANCY_DAYS), addDays(today, FUTURE_DAYS)]
  );
  return forecastFromBookings(today, rows.map((r) => ({ date: r.date, status: r.status, created_date: myNow(new Date(r.created_at)).date })));
}
