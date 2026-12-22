import { q, q1 } from "@/lib/db";
import { GRID, intervalsFor } from "@/lib/booking";
import { addDays, myNow } from "@/lib/util";

export async function daySummary(outlets: any[], date: string) {
  const ids = outlets.map((o) => o.id);
  const b = await q1<any>(
    `SELECT COUNT(*) FILTER (WHERE status IN ('confirmed','checked_in','completed'))::int AS bookings,
            COUNT(*) FILTER (WHERE status = 'checked_in' OR status = 'completed')::int AS arrived,
            COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
            COUNT(*) FILTER (WHERE status = 'no_show')::int AS no_shows,
            COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
     FROM bookings WHERE outlet_id = ANY($1) AND date = $2`,
    [ids, date]
  );
  const m = await q1<any>(
    `SELECT COALESCE(SUM(amount_cents),0)::int AS revenue,
            COALESCE(SUM(amount_cents) FILTER (WHERE online),0)::int AS online,
            COALESCE(SUM(amount_cents) FILTER (WHERE NOT online),0)::int AS counter
     FROM payments WHERE outlet_id = ANY($1) AND date = $2 AND status = 'paid' AND purpose <> 'subscription'`,
    [ids, date]
  );
  const used = await q1<any>(
    "SELECT COUNT(*)::int AS c FROM booking_slots s JOIN resources r ON r.id = s.resource_id WHERE r.outlet_id = ANY($1) AND s.date = $2 AND s.booking_id IS NOT NULL",
    [ids, date]
  );
  const res = await q<any>("SELECT outlet_id, COUNT(*)::int AS c FROM resources WHERE outlet_id = ANY($1) AND active GROUP BY outlet_id", [ids]);
  let capacity = 0;
  for (const o of outlets) {
    const n = res.find((r) => r.outlet_id === o.id)?.c ?? 0;
    capacity += n * intervalsFor(o, date).reduce((s, [a, z]) => s + (z - a) / GRID, 0);
  }
  return { date, ...b, ...m, occupancy: capacity ? Math.round(((used?.c ?? 0) / capacity) * 100) : 0 };
}

export async function revenueSeries(outletIds: string[], from: string, to: string) {
  const rows = await q<any>(
    `SELECT date, COALESCE(SUM(amount_cents),0)::int AS revenue, COALESCE(SUM(amount_cents) FILTER (WHERE online),0)::int AS online
     FROM payments WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status = 'paid' AND purpose <> 'subscription' GROUP BY date`,
    [outletIds, from, to]
  );
  const bk = await q<any>(
    "SELECT date, COUNT(*)::int AS bookings FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ('confirmed','checked_in','completed') GROUP BY date",
    [outletIds, from, to]
  );
  const out: { date: string; revenue: number; online: number; bookings: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = rows.find((x) => x.date === d);
    out.push({ date: d, revenue: r?.revenue ?? 0, online: r?.online ?? 0, bookings: bk.find((x) => x.date === d)?.bookings ?? 0 });
  }
  return out;
}

export async function topServices(outletIds: string[], from: string, to: string) {
  return q<any>(
    `SELECT service_name AS name, COUNT(*)::int AS bookings, COALESCE(SUM(price_cents),0)::int AS value
     FROM bookings WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ('confirmed','checked_in','completed')
     GROUP BY service_name ORDER BY bookings DESC LIMIT 8`,
    [outletIds, from, to]
  );
}

export async function busyHours(outletIds: string[], from: string, to: string) {
  return q<any>(
    `SELECT (start_min / 60)::int AS hour, COUNT(*)::int AS bookings FROM bookings
     WHERE outlet_id = ANY($1) AND date BETWEEN $2 AND $3 AND status IN ('confirmed','checked_in','completed') GROUP BY 1 ORDER BY 1`,
    [outletIds, from, to]
  );
}

export async function lowStock(outletIds: string[]) {
  return q<any>("SELECT * FROM products WHERE outlet_id = ANY($1) AND active AND stock <= low_stock_at ORDER BY stock", [outletIds]);
}

/** Sales rung up at the counter and credited to each staff member, with the commission they earn on it. */
export async function staffEarnings(businessId: string, month: string) {
  return q<any>(
    `SELECT m.id, m.name, m.role, m.commission_pct, m.base_salary_cents,
            COALESCE(SUM(i.qty * i.unit_cents),0)::int AS sales_cents,
            COUNT(DISTINCT i.order_id)::int AS orders
     FROM members m
     LEFT JOIN order_items i ON i.member_id = m.id
       AND i.order_id IN (SELECT id FROM orders WHERE business_id = $1 AND status = 'paid' AND substr(date, 1, 7) = $2)
     WHERE m.business_id = $1 AND m.active GROUP BY m.id ORDER BY sales_cents DESC, m.name`,
    [businessId, month]
  ).then((rows) => rows.map((r) => ({ ...r, commission_cents: Math.round((r.sales_cents * r.commission_pct) / 100), total_cents: r.base_salary_cents + Math.round((r.sales_cents * r.commission_pct) / 100) })));
}

/** Ringgit BookItLah brought back: bookings after a nudge or waitlist offer, and deposits kept from no-shows. */
export async function revenueRecovered(businessId: string, month: string) {
  const nudged = await q1<any>(
    `SELECT COUNT(*)::int AS n, COALESCE(SUM(b.price_cents),0)::int AS cents FROM bookings b JOIN customers c ON c.id = b.customer_id
     WHERE b.business_id = $1 AND substr(b.date,1,7) = $2 AND b.status IN ('confirmed','checked_in','completed')
       AND c.last_nudge_at IS NOT NULL AND b.created_at > c.last_nudge_at AND b.created_at < c.last_nudge_at + interval '7 days'`,
    [businessId, month]
  );
  const waitlisted = await q1<any>(
    `SELECT COUNT(*)::int AS n, COALESCE(SUM(b.price_cents),0)::int AS cents FROM bookings b JOIN customers c ON c.id = b.customer_id
     WHERE b.business_id = $1 AND substr(b.date,1,7) = $2 AND b.status IN ('confirmed','checked_in','completed')
       AND EXISTS (SELECT 1 FROM waitlist w WHERE w.outlet_id = b.outlet_id AND w.date = b.date AND w.status = 'offered'
                   AND ((w.phone <> '' AND w.phone = c.phone) OR (w.email <> '' AND w.email = c.email)) AND b.created_at > w.offered_at)`,
    [businessId, month]
  );
  const kept = await q1<any>(
    "SELECT COUNT(*)::int AS n, COALESCE(SUM(paid_cents),0)::int AS cents FROM bookings WHERE business_id = $1 AND substr(date,1,7) = $2 AND status = 'no_show' AND paid_cents > 0",
    [businessId, month]
  );
  return { nudged, waitlisted, kept, total: (nudged?.cents ?? 0) + (waitlisted?.cents ?? 0) + (kept?.cents ?? 0) };
}

/** Compact picture of the business used by the AI Assistant, the morning brief and Boss on WhatsApp. */
export async function snapshot(business: any, outlets: any[]) {
  const now = myNow();
  const ids = outlets.map((o) => o.id);
  const [today, yesterday, week, services, hours, stock, upcoming] = await Promise.all([
    daySummary(outlets, now.date),
    daySummary(outlets, addDays(now.date, -1)),
    revenueSeries(ids, addDays(now.date, -6), now.date),
    topServices(ids, addDays(now.date, -29), now.date),
    busyHours(ids, addDays(now.date, -29), now.date),
    lowStock(ids),
    q<any>(
      `SELECT b.code, b.date, b.start_min, b.service_name, c.name AS customer FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id
       WHERE b.outlet_id = ANY($1) AND b.status = 'confirmed' AND b.date >= $2 ORDER BY b.date, b.start_min LIMIT 15`,
      [ids, now.date]
    ),
  ]);
  return { business: business.name, outlets: outlets.map((o) => o.name), today, yesterday, last7Days: week, topServices30Days: services, busyHours30Days: hours, lowStock: stock.map((p) => ({ name: p.name, stock: p.stock })), upcoming };
}
