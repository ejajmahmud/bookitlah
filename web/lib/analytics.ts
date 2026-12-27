import { GRID, intervalsFor } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { revenueSeries } from "@/lib/reports";
import { addDays } from "@/lib/util";

// Report queries. Every function is scoped to the outlet ids it is given (the caller takes them from portalCtx),
// bounded by a date range and a LIMIT, and returns zeros rather than throwing when there is nothing to count.

const KEPT = "('confirmed','checked_in','completed')";
const PAID = "status = 'paid' AND purpose <> 'subscription'";
export const MAX_RANGE_DAYS = 366;

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

/** Number of days in a range, counting both ends. */
export function daysIn(from: string, to: string) {
  return Math.max(1, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1);
}

/** Keep a range in order and no longer than a year, so no report can scan without limit. */
export function clampRange(from: string, to: string, maxDays = MAX_RANGE_DAYS) {
  if (to < from) to = from;
  if (daysIn(from, to) > maxDays) from = addDays(to, -(maxDays - 1));
  return { from, to };
}

/** The range of equal length that ends the day before `from`. */
export function previousRange(from: string, to: string) {
  return { from: addDays(from, -daysIn(from, to)), to: addDays(from, -1) };
}

export interface DayPoint {
  date: string;
  revenue: number;
  online: number;
  counter: number;
  bookings: number;
}

/** Money received and bookings kept for every day in the range, with the online and counter split. */
export async function dailySeries(outletIds: string[], from: string, to: string): Promise<DayPoint[]> {
  const r = clampRange(from, to);
  const rows = await revenueSeries(outletIds, r.from, r.to);
  return rows.map((d) => ({ date: d.date, revenue: d.revenue, online: d.online, counter: d.revenue - d.online, bookings: d.bookings }));
}

export interface Totals {
  revenue: number;
  online: number;
  counter: number;
  payments: number;
  /** Bookings that were confirmed, checked in or completed. */
  bookings: number;
  cancelled: number;
  noShows: number;
  pending: number;
  /** Listed price of the bookings kept. */
  bookedValue: number;
  avgBookingValue: number;
  customers: number;
  /** Percent of decided bookings (kept, cancelled or no-show) that were cancelled. */
  cancelRate: number;
  noShowRate: number;
}

export async function periodTotals(outletIds: string[], from: string, to: string): Promise<Totals> {
  const [m, b] = await Promise.all([
    q1<any>(
      `SELECT COALESCE(SUM(amount_cents),0)::int AS revenue, COALESCE(SUM(amount_cents) FILTER (WHERE online),0)::int AS online, COUNT(*)::int AS payments
       FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND ${PAID}`,
      [outletIds, from, to]
    ),
    q1<any>(
      `SELECT COUNT(*) FILTER (WHERE status IN ${KEPT})::int AS kept,
              COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              COUNT(*) FILTER (WHERE status = 'no_show')::int AS no_shows,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
              COALESCE(SUM(price_cents) FILTER (WHERE status IN ${KEPT}),0)::int AS value,
              COUNT(DISTINCT customer_id) FILTER (WHERE status IN ${KEPT})::int AS customers
       FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3`,
      [outletIds, from, to]
    ),
  ]);
  const revenue = m?.revenue ?? 0;
  const online = m?.online ?? 0;
  const kept = b?.kept ?? 0;
  const cancelled = b?.cancelled ?? 0;
  const noShows = b?.no_shows ?? 0;
  const decided = kept + cancelled + noShows;
  return {
    revenue,
    online,
    counter: revenue - online,
    payments: m?.payments ?? 0,
    bookings: kept,
    cancelled,
    noShows,
    pending: b?.pending ?? 0,
    bookedValue: b?.value ?? 0,
    avgBookingValue: kept ? Math.round((b?.value ?? 0) / kept) : 0,
    customers: b?.customers ?? 0,
    cancelRate: pct(cancelled, decided),
    noShowRate: pct(noShows, decided),
  };
}

/** Totals for the range and for the range of equal length just before it. */
export async function periodComparison(outletIds: string[], from: string, to: string) {
  const prev = previousRange(from, to);
  const [current, previous] = await Promise.all([periodTotals(outletIds, from, to), periodTotals(outletIds, prev.from, prev.to)]);
  return { current, previous, previousFrom: prev.from, previousTo: prev.to };
}

/** No-show and cancellation rates on their own. */
export async function lossRates(outletIds: string[], from: string, to: string) {
  const t = await periodTotals(outletIds, from, to);
  return { kept: t.bookings, cancelled: t.cancelled, noShows: t.noShows, cancelRate: t.cancelRate, noShowRate: t.noShowRate };
}

export async function revenueByMethod(outletIds: string[], from: string, to: string): Promise<{ method: string; cents: number; payments: number }[]> {
  return q<any>(
    `SELECT CASE WHEN method = '' THEN (CASE WHEN online THEN 'online' ELSE 'other' END) ELSE method END AS method,
            COALESCE(SUM(amount_cents),0)::int AS cents, COUNT(*)::int AS payments
     FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND ${PAID}
     GROUP BY 1 ORDER BY cents DESC, method LIMIT 12`,
    [outletIds, from, to]
  );
}

export const SOURCES = ["online", "counter", "counter_qr", "whatsapp", "api"] as const;

/** Bookings kept by where they came from. Always returns every source, zero when unused. */
export async function bookingsBySource(outletIds: string[], from: string, to: string): Promise<{ source: string; bookings: number; value: number }[]> {
  const rows = await q<any>(
    `SELECT source, COUNT(*)::int AS bookings, COALESCE(SUM(price_cents),0)::int AS value
     FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ${KEPT} GROUP BY source LIMIT 20`,
    [outletIds, from, to]
  );
  return SOURCES.map((s) => ({ source: s, bookings: rows.find((r) => r.source === s)?.bookings ?? 0, value: rows.find((r) => r.source === s)?.value ?? 0 }));
}

export async function bookingsByStatus(outletIds: string[], from: string, to: string): Promise<{ status: string; bookings: number }[]> {
  return q<any>(
    `SELECT status, COUNT(*)::int AS bookings FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3
     GROUP BY status ORDER BY bookings DESC, status LIMIT 12`,
    [outletIds, from, to]
  );
}

/**
 * Bookings kept by weekday (0 Sunday to 6 Saturday) and starting hour.
 * Booking dates and start times are stored in Malaysia time, so the buckets are Malaysia time with no conversion.
 */
export async function bookingHeatmap(outletIds: string[], from: string, to: string): Promise<{ weekday: number; hour: number; value: number }[]> {
  return q<any>(
    `SELECT EXTRACT(DOW FROM date::date)::int AS weekday, (start_min / 60)::int AS hour, COUNT(*)::int AS value
     FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ${KEPT}
     GROUP BY 1, 2 ORDER BY 1, 2 LIMIT 168`,
    [outletIds, from, to]
  );
}

/** Bookable 15 minute slots at one outlet on one day: active courts, chairs or stations times the slots it is open. */
function capacityOn(outlet: any, units: number, date: string) {
  return units * intervalsFor(outlet, date).reduce((s, [a, z]) => s + (z - a) / GRID, 0);
}

async function unitsByOutlet(outletIds: string[]) {
  const rows = await q<any>("SELECT outlet_id, COUNT(*)::int AS c FROM resources WHERE outlet_id = ANY($1) AND active GROUP BY outlet_id LIMIT 1000", [outletIds]);
  return new Map<string, number>(rows.map((r) => [r.outlet_id, r.c]));
}

export interface Occupancy {
  days: { date: string; booked: number; capacity: number; pct: number }[];
  booked: number;
  capacity: number;
  pct: number;
  byOutlet: { outlet_id: string; booked: number; capacity: number; pct: number }[];
}

/** Booked 15 minute slots over bookable slots, per day and for the whole range. Same method as daySummary. */
export async function occupancyByDay(outlets: any[], from: string, to: string): Promise<Occupancy> {
  const r = clampRange(from, to);
  const ids = outlets.map((o) => o.id);
  const [used, units] = await Promise.all([
    q<any>(
      `SELECT s.date, r.outlet_id, COUNT(*)::int AS c FROM booking_slots s JOIN resources r ON r.id = s.resource_id
       WHERE r.outlet_id = ANY($1) AND s.date BETWEEN $2 AND $3 AND s.booking_id IS NOT NULL GROUP BY s.date, r.outlet_id LIMIT 100000`,
      [ids, r.from, r.to]
    ),
    unitsByOutlet(ids),
  ]);
  const usedAt = new Map<string, number>(used.map((u) => [`${u.outlet_id}|${u.date}`, u.c]));
  const per = new Map<string, { booked: number; capacity: number }>(ids.map((id) => [id, { booked: 0, capacity: 0 }]));
  const days: Occupancy["days"] = [];
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) {
    let booked = 0;
    let capacity = 0;
    for (const o of outlets) {
      const b = usedAt.get(`${o.id}|${d}`) ?? 0;
      const c = capacityOn(o, units.get(o.id) ?? 0, d);
      booked += b;
      capacity += c;
      const p = per.get(o.id)!;
      p.booked += b;
      p.capacity += c;
    }
    days.push({ date: d, booked, capacity, pct: Math.min(100, pct(booked, capacity)) });
  }
  const booked = days.reduce((s, d) => s + d.booked, 0);
  const capacity = days.reduce((s, d) => s + d.capacity, 0);
  return {
    days,
    booked,
    capacity,
    pct: Math.min(100, pct(booked, capacity)),
    byOutlet: ids.map((id) => ({ outlet_id: id, ...per.get(id)!, pct: Math.min(100, pct(per.get(id)!.booked, per.get(id)!.capacity)) })),
  };
}

export async function servicePerformance(outletIds: string[], from: string, to: string): Promise<{ name: string; bookings: number; revenue: number; avg: number; minutes: number }[]> {
  const rows = await q<any>(
    `SELECT service_name AS name, COUNT(*)::int AS bookings, COALESCE(SUM(price_cents),0)::int AS revenue, COALESCE(SUM(end_min - start_min),0)::int AS minutes
     FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ${KEPT}
     GROUP BY service_name ORDER BY revenue DESC, bookings DESC, service_name LIMIT 20`,
    [outletIds, from, to]
  );
  return rows.map((r) => ({ ...r, name: r.name || "Unnamed", avg: r.bookings ? Math.round(r.revenue / r.bookings) : 0 }));
}

export interface ResourceUse {
  id: string;
  name: string;
  kind: string;
  outlet_id: string;
  outlet: string;
  bookings: number;
  /** Hours booked in the range. */
  hours: number;
  /** Hours the outlet was open in the range. */
  bookableHours: number;
  /** Share of bookable hours that were booked. */
  pct: number;
}

/** Hours booked on each court, chair or station and the share of the hours it could have been booked. */
export async function resourceUtilisation(outlets: any[], from: string, to: string): Promise<ResourceUse[]> {
  const r = clampRange(from, to);
  const ids = outlets.map((o) => o.id);
  const rows = await q<any>(
    `SELECT r.id, r.name, r.kind, r.outlet_id, COALESCE(u.slots,0)::int AS slots, COALESCE(u.bookings,0)::int AS bookings
     FROM resources r
     LEFT JOIN (SELECT resource_id, COUNT(*) AS slots, COUNT(DISTINCT booking_id) AS bookings FROM booking_slots
                WHERE date BETWEEN $2 AND $3 AND booking_id IS NOT NULL GROUP BY resource_id) u ON u.resource_id = r.id
     WHERE r.outlet_id = ANY($1) AND (r.active OR COALESCE(u.slots,0) > 0)
     ORDER BY r.outlet_id, r.sort, r.name LIMIT 200`,
    [ids, r.from, r.to]
  );
  const openMinutes = new Map<string, number>();
  for (const o of outlets) {
    let total = 0;
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) total += intervalsFor(o, d).reduce((s, [a, z]) => s + (z - a), 0);
    openMinutes.set(o.id, total);
  }
  return rows.map((x) => {
    const open = openMinutes.get(x.outlet_id) ?? 0;
    const minutes = x.slots * GRID;
    return {
      id: x.id,
      name: x.name,
      kind: x.kind,
      outlet_id: x.outlet_id,
      outlet: outlets.find((o) => o.id === x.outlet_id)?.name ?? "",
      bookings: x.bookings,
      hours: Math.round((minutes / 60) * 100) / 100,
      bookableHours: Math.round((open / 60) * 100) / 100,
      pct: Math.min(100, pct(minutes, open)),
    };
  });
}

export interface CustomerMetrics {
  /** Customers with at least one visit in the range. */
  active: number;
  /** Of those, the ones whose first ever visit falls inside the range. */
  fresh: number;
  returning: number;
  /** Active customers who have visited more than once, counting earlier visits too. */
  repeaters: number;
  repeatRate: number;
  /** Visits in the range: bookings kept plus counter sales that were not for a booking. */
  visits: number;
  avgSpendPerVisit: number;
  top: { id: string; name: string; phone: string; spend: number; visits: number }[];
}

export async function customerMetrics(outletIds: string[], from: string, to: string): Promise<CustomerMetrics> {
  const activity = `
    SELECT customer_id, date FROM bookings WHERE outlet_id = ANY($1) AND status IN ${KEPT} AND date <= $3
    UNION ALL
    SELECT customer_id, date FROM orders WHERE outlet_id = ANY($1) AND status = 'paid' AND booking_id IS NULL AND date <= $3`;
  const [who, all, money, top] = await Promise.all([
    q1<any>(
      `WITH act AS (${activity}),
            per AS (SELECT customer_id, MIN(date) AS first_date, COUNT(*) AS total, COUNT(*) FILTER (WHERE date >= $2) AS in_period
                    FROM act WHERE customer_id IS NOT NULL GROUP BY customer_id)
       SELECT COUNT(*) FILTER (WHERE in_period > 0)::int AS active,
              COUNT(*) FILTER (WHERE in_period > 0 AND first_date >= $2)::int AS fresh,
              COUNT(*) FILTER (WHERE in_period > 0 AND total > 1)::int AS repeaters
       FROM per`,
      [outletIds, from, to]
    ),
    q1<any>(`WITH act AS (${activity}) SELECT COUNT(*)::int AS visits FROM act WHERE date >= $2`, [outletIds, from, to]),
    q1<any>(`SELECT COALESCE(SUM(amount_cents),0)::int AS cents FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND ${PAID}`, [outletIds, from, to]),
    q<any>(
      `WITH act AS (${activity}),
            seen AS (SELECT customer_id, COUNT(*)::int AS visits FROM act WHERE date >= $2 AND customer_id IS NOT NULL GROUP BY customer_id)
       SELECT c.id, c.name, c.phone, SUM(p.amount_cents)::int AS spend, COALESCE(MAX(seen.visits),0)::int AS visits
       FROM payments p
       LEFT JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN orders o ON o.id = p.order_id
       JOIN customers c ON c.id = COALESCE(b.customer_id, o.customer_id)
       LEFT JOIN seen ON seen.customer_id = c.id
       WHERE p.outlet_id = ANY($1) AND p.date BETWEEN $2 AND $3 AND p.status = 'paid' AND p.purpose <> 'subscription'
       GROUP BY c.id, c.name, c.phone ORDER BY spend DESC, c.name LIMIT 10`,
      [outletIds, from, to]
    ),
  ]);
  const active = who?.active ?? 0;
  const fresh = who?.fresh ?? 0;
  const visits = all?.visits ?? 0;
  return {
    active,
    fresh,
    returning: active - fresh,
    repeaters: who?.repeaters ?? 0,
    repeatRate: pct(who?.repeaters ?? 0, active),
    visits,
    avgSpendPerVisit: visits ? Math.round((money?.cents ?? 0) / visits) : 0,
    top,
  };
}

/** Counter sales credited to each staff member, and the bookings they were assigned. */
export async function staffSales(outletIds: string[], from: string, to: string): Promise<{ id: string; name: string; role: string; sales_cents: number; items: number; orders: number; bookings: number }[]> {
  const [sales, served] = await Promise.all([
    q<any>(
      `SELECT m.id, m.name, m.role, COALESCE(SUM(i.qty * i.unit_cents),0)::int AS sales_cents, COALESCE(SUM(i.qty),0)::int AS items, COUNT(DISTINCT i.order_id)::int AS orders
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN members m ON m.id = i.member_id
       WHERE o.outlet_id = ANY($1) AND o.status = 'paid' AND o.date BETWEEN $2 AND $3
       GROUP BY m.id, m.name, m.role ORDER BY sales_cents DESC, m.name LIMIT 50`,
      [outletIds, from, to]
    ),
    q<any>(
      `SELECT m.id, m.name, m.role, COUNT(*)::int AS bookings FROM bookings b JOIN members m ON m.id = b.member_id
       WHERE b.outlet_id = ANY($1) AND b.date BETWEEN $2 AND $3 AND b.status IN ${KEPT}
       GROUP BY m.id, m.name, m.role ORDER BY bookings DESC, m.name LIMIT 50`,
      [outletIds, from, to]
    ),
  ]);
  const out = sales.map((s) => ({ ...s, bookings: served.find((b) => b.id === s.id)?.bookings ?? 0 }));
  for (const b of served) if (!out.some((s) => s.id === b.id)) out.push({ id: b.id, name: b.name, role: b.role, sales_cents: 0, items: 0, orders: 0, bookings: b.bookings });
  return out;
}

/** How far ahead people book: days between making the booking (Malaysia date) and the booking date. */
export async function leadTime(outletIds: string[], from: string, to: string) {
  const r = await q1<any>(
    `SELECT COUNT(*)::int AS n, COALESCE(AVG(d),0)::float AS avg,
            COUNT(*) FILTER (WHERE d = 0)::int AS same_day,
            COUNT(*) FILTER (WHERE d BETWEEN 1 AND 2)::int AS short,
            COUNT(*) FILTER (WHERE d BETWEEN 3 AND 7)::int AS week,
            COUNT(*) FILTER (WHERE d > 7)::int AS later
     FROM (SELECT GREATEST(0, date::date - ((created_at AT TIME ZONE 'UTC') + interval '8 hours')::date) AS d
           FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ${KEPT}) x`,
    [outletIds, from, to]
  );
  return {
    bookings: r?.n ?? 0,
    avgDays: Math.round((r?.avg ?? 0) * 10) / 10,
    sameDay: r?.same_day ?? 0,
    oneToTwoDays: r?.short ?? 0,
    threeToSevenDays: r?.week ?? 0,
    overAWeek: r?.later ?? 0,
  };
}

/** Best selling products by quantity, with the money they brought in and the stock left now. */
export async function productSales(outletIds: string[], from: string, to: string): Promise<{ id: string; name: string; qty: number; revenue: number; stock: number; low: boolean }[]> {
  const rows = await q<any>(
    `SELECT p.id, p.name, p.stock, p.low_stock_at, SUM(i.qty)::int AS qty, SUM(i.qty * i.unit_cents)::int AS revenue
     FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.ref_id
     WHERE i.kind = 'product' AND o.outlet_id = ANY($1) AND p.outlet_id = ANY($1) AND o.status = 'paid' AND o.date BETWEEN $2 AND $3
     GROUP BY p.id, p.name, p.stock, p.low_stock_at ORDER BY qty DESC, revenue DESC, p.name LIMIT 20`,
    [outletIds, from, to]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, qty: r.qty, revenue: r.revenue, stock: r.stock, low: r.stock <= r.low_stock_at }));
}

/** Promo codes used on bookings that were not cancelled, and the discount each gave away. */
export async function promoUsage(outletIds: string[], from: string, to: string): Promise<{ code: string; uses: number; discount_cents: number; revenue: number }[]> {
  return q<any>(
    `SELECT promo_code AS code, COUNT(*)::int AS uses, COALESCE(SUM(discount_cents),0)::int AS discount_cents, COALESCE(SUM(price_cents),0)::int AS revenue
     FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND promo_code <> '' AND status IN ${KEPT}
     GROUP BY promo_code ORDER BY uses DESC, promo_code LIMIT 20`,
    [outletIds, from, to]
  );
}

/** One row per outlet for the multi-outlet comparison table. */
export async function outletComparison(outlets: any[], from: string, to: string) {
  const ids = outlets.map((o) => o.id);
  const [money, counts, occ] = await Promise.all([
    q<any>(
      `SELECT outlet_id, COALESCE(SUM(amount_cents),0)::int AS revenue, COALESCE(SUM(amount_cents) FILTER (WHERE online),0)::int AS online
       FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND ${PAID} GROUP BY outlet_id LIMIT 1000`,
      [ids, from, to]
    ),
    q<any>(
      `SELECT outlet_id, COUNT(*) FILTER (WHERE status IN ${KEPT})::int AS bookings, COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              COUNT(*) FILTER (WHERE status = 'no_show')::int AS no_shows
       FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 GROUP BY outlet_id LIMIT 1000`,
      [ids, from, to]
    ),
    occupancyByDay(outlets, from, to),
  ]);
  return outlets.map((o) => {
    const m = money.find((x) => x.outlet_id === o.id);
    const c = counts.find((x) => x.outlet_id === o.id);
    return {
      id: o.id as string,
      name: o.name as string,
      revenue: m?.revenue ?? 0,
      online: m?.online ?? 0,
      counter: (m?.revenue ?? 0) - (m?.online ?? 0),
      bookings: c?.bookings ?? 0,
      cancelled: c?.cancelled ?? 0,
      noShows: c?.no_shows ?? 0,
      occupancy: occ.byOutlet.find((x) => x.outlet_id === o.id)?.pct ?? 0,
    };
  });
}
