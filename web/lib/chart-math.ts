// Pure maths behind components/charts.tsx. No React, no database, so it can be unit tested on its own.

/** Round a positive number up to a tidy value: 1, 2, 2.5, 5 or 10 times a power of ten. */
export function niceMax(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** Evenly spaced axis values from 0 up to the first tidy step at or above `max`. */
export function axisTicks(max: number, count = 4, integer = false): number[] {
  const top = Number.isFinite(max) && max > 0 ? max : 0;
  let step = niceMax((top || 1) / Math.max(1, count));
  if (integer) step = Math.max(1, Math.ceil(step));
  const n = Math.max(1, Math.ceil(top / step - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => Math.round(i * step * 1e6) / 1e6);
}

/**
 * Which of `n` positions get a label when only `maxLabels` fit.
 * Always keeps the first and the last, and spaces the rest evenly so labels never touch.
 */
export function thinTicks(n: number, maxLabels: number): number[] {
  if (!Number.isFinite(n) || n <= 0) return [];
  if (maxLabels < 2 || n === 1) return [0];
  if (n <= maxLabels) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil((n - 1) / (maxLabels - 1));
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  const last = n - 1;
  if (out[out.length - 1] !== last) {
    if (last - out[out.length - 1] < step / 2) out[out.length - 1] = last;
    else out.push(last);
  }
  return out;
}

/** Map a value in 0..max onto 0..size. Safe when max is 0. */
export function scale(v: number, max: number, size = 100): number {
  if (!Number.isFinite(v) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(size, Math.max(0, (v / max) * size));
}

/** Points for a line across a w by h box, y measured from the top. One value gives a flat line. */
export function linePoints(values: number[], max: number, w = 100, h = 100): [number, number][] {
  const y = (v: number) => Math.round((h - scale(v, max, h)) * 100) / 100;
  if (values.length === 0) return [];
  if (values.length === 1) return [[0, y(values[0])], [w, y(values[0])]];
  return values.map((v, i) => [Math.round(((i / (values.length - 1)) * w) * 100) / 100, y(v)]);
}

export function pathOf(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
}

export function areaOf(points: [number, number][], h = 100): string {
  if (points.length === 0) return "";
  return `${pathOf(points)} L${points[points.length - 1][0]} ${h} L${points[0][0]} ${h} Z`;
}

/** Percent change from previous to current, or null when there is nothing to compare against. */
export function pctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/** Whole percent of part in total. 0 when the total is 0. */
export function shareOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** Share and starting offset (both out of 100) of each slice of a ring. All zeros when the total is 0. */
export function donutSegments(values: number[]): { pct: number; offset: number }[] {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = clean.reduce((s, v) => s + v, 0);
  let offset = 0;
  return clean.map((v) => {
    const pct = total > 0 ? (v / total) * 100 : 0;
    const seg = { pct: Math.round(pct * 1000) / 1000, offset: Math.round(offset * 1000) / 1000 };
    offset += pct;
    return seg;
  });
}

/** Colour step for a heatmap cell: 0 for nothing, then 1 up to levels - 1 for the busiest. */
export function heatLevel(v: number, max: number, levels = 5): number {
  if (!Number.isFinite(v) || v <= 0 || max <= 0) return 0;
  return Math.min(levels - 1, Math.max(1, Math.ceil((v / max) * (levels - 1) - 1e-9)));
}

/** 1234 becomes 1.2k, 2500000 becomes 2.5m. */
export function compact(v: number): string {
  const a = Math.abs(v);
  const trim = (x: number) => String(Math.round(x * 10) / 10);
  if (a >= 1_000_000) return `${trim(v / 1_000_000)}m`;
  if (a >= 1_000) return `${trim(v / 1_000)}k`;
  return trim(v);
}

export function compactRm(cents: number): string {
  return `RM${compact((cents ?? 0) / 100)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** '2026-12-03' becomes '3 Dec'. Anything else is returned unchanged. */
export function shortDate(date: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ""}`.trim();
}

/** 0 becomes 12am, 13 becomes 1pm. */
export function hourLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`;
}
