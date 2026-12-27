import { q, q1 } from "@/lib/db";

export const COUNTER_METHODS = [
  { key: "cash", label: "Cash" },
  { key: "duitnow_qr", label: "DuitNow QR" },
  { key: "card", label: "Card" },
  { key: "bank_transfer", label: "Bank transfer" },
] as const;

export type ClosingState = "over" | "short" | "balanced";

/**
 * Cash closing maths, all in sen. The till should hold the opening float plus the day's cash sales.
 * A positive difference means there is more cash than expected.
 */
export function closingDifference(countedCents: number, floatCents: number, expectedCents: number) {
  const cents = Math.round(countedCents || 0) - Math.round(floatCents || 0) - Math.round(expectedCents || 0);
  const state: ClosingState = cents > 0 ? "over" : cents < 0 ? "short" : "balanced";
  const label = state === "over" ? "Over" : state === "short" ? "Short" : "Balanced";
  return { cents, state, label };
}

/** What the counter took at one outlet on one day, by payment method. Online payments are left out. */
export async function counterTakings(outletId: string, date: string) {
  const rows = await q<{ method: string; cents: number; n: number }>(
    `SELECT method, COALESCE(SUM(amount_cents),0)::int AS cents, COUNT(*)::int AS n FROM payments
     WHERE outlet_id = $1 AND date = $2 AND status = 'paid' AND online = false GROUP BY method`,
    [outletId, date]
  );
  const known = new Set<string>(COUNTER_METHODS.map((m) => m.key));
  const byMethod = [
    ...COUNTER_METHODS.map((m) => {
      const r = rows.find((x) => x.method === m.key);
      return { key: m.key as string, label: m.label as string, cents: r?.cents ?? 0, count: r?.n ?? 0 };
    }),
    ...rows.filter((r) => !known.has(r.method)).map((r) => ({ key: r.method, label: r.method || "Other", cents: r.cents, count: r.n })),
  ];
  // Paid online on this day. It never touches the till, so it sits outside the cash count.
  const online = await q1<{ cents: number; n: number }>(
    `SELECT COALESCE(SUM(amount_cents),0)::int AS cents, COUNT(*)::int AS n FROM payments
     WHERE outlet_id = $1 AND date = $2 AND status = 'paid' AND online = true AND purpose <> 'subscription'`,
    [outletId, date]
  );
  const totalCents = byMethod.reduce((s, m) => s + m.cents, 0);
  return { byMethod, cashCents: byMethod.find((m) => m.key === "cash")?.cents ?? 0, totalCents, onlineCents: online?.cents ?? 0, onlineCount: online?.n ?? 0, dayCents: totalCents + (online?.cents ?? 0) };
}

/** Save the closing for one outlet and day. Saving again for the same day replaces the earlier count. */
export async function saveClosing(outletId: string, date: string, input: { countedCents: number; floatCents: number; note?: string; byName?: string }) {
  const { cashCents } = await counterTakings(outletId, date);
  return q1<any>(
    `INSERT INTO cash_closings (outlet_id, date, expected_cents, counted_cents, float_cents, note, by_name) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (outlet_id, date) DO UPDATE SET expected_cents = EXCLUDED.expected_cents, counted_cents = EXCLUDED.counted_cents,
       float_cents = EXCLUDED.float_cents, note = EXCLUDED.note, by_name = EXCLUDED.by_name, created_at = now()
     RETURNING *`,
    [outletId, date, cashCents, Math.round(input.countedCents), Math.round(input.floatCents), (input.note ?? "").slice(0, 300), (input.byName ?? "").slice(0, 80)]
  );
}

export async function recentClosings(outletId: string, limit = 30) {
  return q<any>("SELECT * FROM cash_closings WHERE outlet_id = $1 ORDER BY date DESC LIMIT $2", [outletId, limit]);
}
