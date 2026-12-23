import type { CSSProperties, ReactNode } from "react";
import { areaOf, axisTicks, compact, compactRm, donutSegments, heatLevel, hourLabel, linePoints, pathOf, pctChange, scale, shareOf, shortDate, thinTicks } from "@/lib/chart-math";
import { rm } from "@/lib/util";

// Server-rendered inline SVG charts. No client JavaScript and no chart library.
// Shapes are drawn in a stretchable SVG (viewBox + preserveAspectRatio="none") and every label is real HTML text,
// so charts fill any container width while text stays crisp and readable on a phone.

export type Unit = "rm" | "count" | "percent";

const PALETTE = [
  { stroke: "stroke-blue-600 dark:stroke-blue-400", fill: "fill-blue-600 dark:fill-blue-500", soft: "fill-blue-600/10 dark:fill-blue-400/15" },
  { stroke: "stroke-emerald-500 dark:stroke-emerald-400", fill: "fill-emerald-500 dark:fill-emerald-400", soft: "fill-emerald-500/10 dark:fill-emerald-400/15" },
  { stroke: "stroke-amber-500 dark:stroke-amber-400", fill: "fill-amber-500 dark:fill-amber-400", soft: "fill-amber-500/10 dark:fill-amber-400/15" },
  { stroke: "stroke-violet-500 dark:stroke-violet-400", fill: "fill-violet-500 dark:fill-violet-400", soft: "fill-violet-500/10 dark:fill-violet-400/15" },
  { stroke: "stroke-rose-500 dark:stroke-rose-400", fill: "fill-rose-500 dark:fill-rose-400", soft: "fill-rose-500/10 dark:fill-rose-400/15" },
  { stroke: "stroke-zinc-400 dark:stroke-zinc-500", fill: "fill-zinc-400 dark:fill-zinc-500", soft: "fill-zinc-400/10 dark:fill-zinc-500/15" },
] as const;

const GRID_LINE = "stroke-zinc-200 dark:stroke-zinc-800";
const AXIS_TEXT = "text-[10px] leading-none text-zinc-500 sm:text-[11px] dark:text-zinc-400";

function full(unit: Unit, v: number) {
  if (unit === "rm") return rm(v);
  if (unit === "percent") return `${v}%`;
  return v.toLocaleString("en-MY");
}

function axis(unit: Unit, v: number) {
  if (unit === "rm") return compactRm(v);
  if (unit === "percent") return `${v}%`;
  return compact(v);
}

function ticksFor(unit: Unit, max: number) {
  return unit === "percent" ? [0, 25, 50, 75, 100] : axisTicks(max, 4, unit === "count");
}

/** A printed colour swatch. An SVG rather than a background colour, so it survives printing. */
function Swatch({ i }: { i: number }) {
  return (
    <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
      <rect width="10" height="10" rx="3" className={PALETTE[i % PALETTE.length].fill} />
    </svg>
  );
}

function Legend({ names }: { names: string[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300" aria-hidden="true">
      {names.map((n, i) => (
        <span key={n} className="inline-flex items-center gap-1.5">
          <Swatch i={i} />
          {n}
        </span>
      ))}
    </div>
  );
}

function EmptyChart({ label, height }: { label: string; height: number }) {
  return (
    <figure aria-label={label} className="w-full">
      <div className="bk-muted flex items-center justify-center rounded-xl border border-dashed border-zinc-200 px-4 text-center text-sm dark:border-zinc-800" style={{ height }}>
        No data in this period
      </div>
    </figure>
  );
}

/** Keep the first and last axis labels inside the plot instead of hanging over its edges. */
function xStyle(pct: number): CSSProperties {
  if (pct < 6) return { left: `${pct}%` };
  if (pct > 94) return { left: `${pct}%`, transform: "translateX(-100%)" };
  return { left: `${pct}%`, transform: "translateX(-50%)" };
}

/** On a phone every second label is dropped, always keeping the last one. */
function hideOnPhone(k: number, len: number) {
  if (len <= 4 || k === len - 1) return false;
  if (k === len - 2 && (len - 1) % 2 === 1) return true;
  return k % 2 === 1;
}

function Frame({
  label,
  height,
  ticks,
  unit,
  legend,
  xLabels,
  table,
  children,
}: {
  label: string;
  height: number;
  ticks: number[];
  unit: Unit;
  legend?: string[];
  xLabels: { pct: number; text: string }[];
  table: ReactNode;
  children: ReactNode;
}) {
  const top = ticks[ticks.length - 1] || 1;
  return (
    <figure aria-label={label} className="w-full">
      {legend && legend.length > 1 ? <Legend names={legend} /> : null}
      <div className="flex gap-2">
        <div className={`relative w-11 shrink-0 ${AXIS_TEXT}`} style={{ height }} aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 whitespace-nowrap tabular-nums" style={{ top: `${100 - scale(t, top)}%` }}>
              {axis(unit, t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" focusable="false">
            {ticks.map((t) => (
              <line key={t} x1="0" x2="100" y1={100 - scale(t, top)} y2={100 - scale(t, top)} strokeWidth="1" vectorEffect="non-scaling-stroke" className={GRID_LINE} />
            ))}
            {children}
          </svg>
        </div>
      </div>
      <div className={`relative ml-13 mt-2 h-4 ${AXIS_TEXT}`} aria-hidden="true">
        {xLabels.map((x, k) => (
          <span key={`${x.pct}-${x.text}`} className={`absolute top-0 whitespace-nowrap ${hideOnPhone(k, xLabels.length) ? "hidden sm:block" : ""}`} style={xStyle(x.pct)}>
            {x.text}
          </span>
        ))}
      </div>
      {table}
    </figure>
  );
}

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One or two lines over dates, with a soft area fill, gridlines and date ticks that thin out on their own. */
export function LineChart({
  data,
  series = ["Value"],
  unit = "count",
  label,
  height = 220,
}: {
  data: { date: string; value: number; value2?: number }[];
  /** Names of the first and, when used, the second line. */
  series?: string[];
  unit?: Unit;
  /** What the chart shows, read out by screen readers. */
  label: string;
  height?: number;
}) {
  const two = series.length > 1;
  if (data.length === 0 || data.every((d) => !d.value && !(two && d.value2))) return <EmptyChart label={label} height={height + 24} />;
  const max = Math.max(...data.map((d) => Math.max(d.value, two ? d.value2 ?? 0 : 0)));
  const ticks = ticksFor(unit, max);
  const top = ticks[ticks.length - 1];
  const n = data.length;
  const lines = [data.map((d) => d.value), ...(two ? [data.map((d) => d.value2 ?? 0)] : [])].map((v) => linePoints(v, top));
  const xLabels = thinTicks(n, 7).map((i) => ({ pct: n === 1 ? 50 : (i / (n - 1)) * 100, text: shortDate(data[i].date) }));
  return (
    <Frame
      label={label}
      height={height}
      ticks={ticks}
      unit={unit}
      legend={series}
      xLabels={xLabels}
      table={<DataTable caption={label} head={["Date", ...series.slice(0, two ? 2 : 1)]} rows={data.map((d) => [d.date, full(unit, d.value), ...(two ? [full(unit, d.value2 ?? 0)] : [])])} />}
    >
      {lines.map((pts, i) => (
        <path key={`a${i}`} d={areaOf(pts)} className={PALETTE[i].soft} stroke="none" />
      ))}
      {lines.map((pts, i) => (
        <path key={`l${i}`} d={pathOf(pts)} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={PALETTE[i].stroke} />
      ))}
    </Frame>
  );
}

/** Vertical bars. Give `value2` and a second series name to stack a second colour on top. */
export function BarChart({
  data,
  series = ["Value"],
  unit = "count",
  label,
  height = 220,
  dates = false,
}: {
  data: { label: string; value: number; value2?: number }[];
  series?: string[];
  unit?: Unit;
  label: string;
  height?: number;
  /** Set when each label is a 'YYYY-MM-DD' date, to print it as '3 Dec'. */
  dates?: boolean;
}) {
  const two = series.length > 1;
  const total = (d: { value: number; value2?: number }) => d.value + (two ? d.value2 ?? 0 : 0);
  if (data.length === 0 || data.every((d) => !total(d))) return <EmptyChart label={label} height={height + 24} />;
  const ticks = ticksFor(unit, Math.max(...data.map(total)));
  const top = ticks[ticks.length - 1];
  const n = data.length;
  const slot = 100 / n;
  const pad = n > 60 ? 0.08 : n > 20 ? 0.15 : 0.22;
  const name = (d: { label: string }) => (dates ? shortDate(d.label) : d.label);
  const xLabels = thinTicks(n, dates ? 7 : Math.min(n, 12)).map((i) => ({ pct: (i + 0.5) * slot, text: name(data[i]) }));
  return (
    <Frame
      label={label}
      height={height}
      ticks={ticks}
      unit={unit}
      legend={series}
      xLabels={xLabels}
      table={<DataTable caption={label} head={[dates ? "Date" : "Item", ...series.slice(0, two ? 2 : 1)]} rows={data.map((d) => [d.label, full(unit, d.value), ...(two ? [full(unit, d.value2 ?? 0)] : [])])} />}
    >
      {data.map((d, i) => {
        const h1 = scale(d.value, top);
        const h2 = two ? scale(d.value2 ?? 0, top) : 0;
        const x = (i + pad) * slot;
        const w = slot * (1 - pad * 2);
        return (
          <g key={`${d.label}-${i}`}>
            <title>{`${name(d)}: ${full(unit, d.value)}${two ? ` ${series[0]}, ${full(unit, d.value2 ?? 0)} ${series[1]}` : ""}`}</title>
            {h1 > 0 ? <rect x={x} y={100 - h1} width={w} height={h1} className={PALETTE[0].fill} /> : null}
            {h2 > 0 ? <rect x={x} y={100 - h1 - h2} width={w} height={h2} className={PALETTE[1].fill} /> : null}
          </g>
        );
      })}
    </Frame>
  );
}

/** Share of a total as a ring, with a legend listing each label, its value and its percent. */
export function Donut({
  data,
  unit = "count",
  label,
  centerLabel = "Total",
}: {
  data: { label: string; value: number }[];
  unit?: Unit;
  label: string;
  /** Small caption under the total in the middle of the ring. */
  centerLabel?: string;
}) {
  const positive = data.filter((d) => d.value > 0);
  // Never more than six colours: the smallest slices are folded into "Other".
  const shown = positive.length > 6 ? [...positive.slice(0, 5), { label: "Other", value: positive.slice(5).reduce((s, d) => s + d.value, 0) }] : positive;
  const total = shown.reduce((s, d) => s + d.value, 0);
  const segs = donutSegments(shown.map((d) => d.value));
  return (
    <figure aria-label={label} className="flex w-full flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 42 42" preserveAspectRatio="xMidYMid meet" className="h-full w-full -rotate-90" aria-hidden="true" focusable="false">
          <circle cx="21" cy="21" r="15.9155" fill="none" strokeWidth="5" className="stroke-zinc-100 dark:stroke-zinc-800" />
          {segs.map((s, i) =>
            s.pct > 0 ? (
              <circle key={shown[i].label} cx="21" cy="21" r="15.9155" fill="none" strokeWidth="5" strokeDasharray={`${s.pct} ${100 - s.pct}`} strokeDashoffset={-s.offset} className={PALETTE[i % PALETTE.length].stroke} />
            ) : null
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
          <span className="text-base font-bold text-zinc-950 dark:text-white">{total > 0 ? axis(unit, total) : "0"}</span>
          <span className="bk-muted text-[11px]">{centerLabel}</span>
        </div>
      </div>
      {total > 0 ? (
        <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
          {shown.map((d, i) => (
            <li key={d.label} className="flex items-center gap-2">
              <Swatch i={i} />
              <span className="min-w-0 flex-1 truncate text-zinc-700 dark:text-zinc-300">{d.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{full(unit, d.value)}</span>
              <span className="bk-muted w-10 shrink-0 text-right text-xs tabular-nums">{shareOf(d.value, total)}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="bk-muted flex-1 text-center text-sm sm:text-left">No data in this period</p>
      )}
    </figure>
  );
}

const HEAT = [
  "fill-zinc-100 dark:fill-zinc-800",
  "fill-blue-200 dark:fill-blue-950",
  "fill-blue-400 dark:fill-blue-800",
  "fill-blue-600 dark:fill-blue-600",
  "fill-blue-800 dark:fill-blue-400",
];
const WEEK = [
  { day: 1, short: "Mon", long: "Monday" },
  { day: 2, short: "Tue", long: "Tuesday" },
  { day: 3, short: "Wed", long: "Wednesday" },
  { day: 4, short: "Thu", long: "Thursday" },
  { day: 5, short: "Fri", long: "Friday" },
  { day: 6, short: "Sat", long: "Saturday" },
  { day: 0, short: "Sun", long: "Sunday" },
];

/** Weekday rows by hour columns, darker where there is more. Weekday is 0 for Sunday to 6 for Saturday. */
export function Heatmap({
  cells,
  label,
  noun = "bookings",
  fromHour,
  toHour,
}: {
  cells: { weekday: number; hour: number; value: number }[];
  label: string;
  /** What is being counted, used in tooltips: "12 bookings". */
  noun?: string;
  /** First and last hour of the day to draw (0 to 23). Defaults to the hours that have data. */
  fromHour?: number;
  toHour?: number;
}) {
  const live = cells.filter((c) => c.value > 0 && c.hour >= 0 && c.hour <= 23);
  const rowH = 26;
  if (live.length === 0) return <EmptyChart label={label} height={rowH * 7 + 48} />;
  const h0 = Math.max(0, Math.min(fromHour ?? 23, ...live.map((c) => c.hour)));
  const h1 = Math.min(23, Math.max(toHour ?? 0, ...live.map((c) => c.hour)));
  const cols = h1 - h0 + 1;
  const at = new Map(live.map((c) => [`${c.weekday}-${c.hour}`, c.value]));
  const max = Math.max(...live.map((c) => c.value));
  const peak = live.reduce((a, b) => (b.value > a.value ? b : a));
  const peakDay = WEEK.find((w) => w.day === peak.weekday);
  const hours = Array.from({ length: cols }, (_, i) => h0 + i);
  const xLabels = thinTicks(cols, 8).map((i) => ({ pct: ((i + 0.5) / cols) * 100, text: hourLabel(h0 + i) }));
  return (
    <figure aria-label={label} className="w-full">
      <div className="flex gap-2">
        <div className={`flex w-8 shrink-0 flex-col ${AXIS_TEXT}`} aria-hidden="true">
          {WEEK.map((w) => (
            <span key={w.day} className="flex items-center" style={{ height: rowH }}>{w.short}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: rowH * 7 }}>
          <svg viewBox={`0 0 ${cols} 7`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
            {WEEK.map((w, r) =>
              hours.map((h, c) => {
                const v = at.get(`${w.day}-${h}`) ?? 0;
                return (
                  <rect key={`${w.day}-${h}`} x={c + 0.05} y={r + 0.07} width={0.9} height={0.86} className={HEAT[heatLevel(v, max, HEAT.length)]}>
                    <title>{`${w.long} ${hourLabel(h)}: ${v} ${noun}`}</title>
                  </rect>
                );
              })
            )}
          </svg>
        </div>
      </div>
      <div className={`relative ml-10 mt-2 h-4 ${AXIS_TEXT}`} aria-hidden="true">
        {xLabels.map((x, k) => (
          <span key={x.text} className={`absolute top-0 whitespace-nowrap ${hideOnPhone(k, xLabels.length) ? "hidden sm:block" : ""}`} style={xStyle(x.pct)}>
            {x.text}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-300">
        <span>
          Busiest: {peakDay?.long ?? ""} {hourLabel(peak.hour)} ({peak.value} {noun})
        </span>
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          Less
          {HEAT.map((cls) => (
            <svg key={cls} viewBox="0 0 10 10" className="h-3 w-3">
              <rect width="10" height="10" rx="2" className={cls} />
            </svg>
          ))}
          More
        </span>
      </figcaption>
      <DataTable
        caption={label}
        head={["Day", ...hours.map(hourLabel)]}
        rows={WEEK.map((w) => [w.long, ...hours.map((h) => at.get(`${w.day}-${h}`) ?? 0)])}
      />
    </figure>
  );
}

/** Tiny trend line for a stat card. Decorative unless a label is given. */
export function Sparkline({ values, label, color = 0, className = "h-9" }: { values: number[]; label?: string; color?: number; className?: string }) {
  const max = Math.max(0, ...values);
  const pts = linePoints(values.length ? values : [0], max || 1, 100, 100).map(([x, y]) => [x, 6 + y * 0.88] as [number, number]);
  const p = max > 0 ? PALETTE[color % PALETTE.length] : PALETTE[5];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`block w-full overflow-visible ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
      focusable="false"
    >
      <path d={areaOf(pts)} className={p.soft} stroke="none" />
      <path d={pathOf(pts)} fill="none" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={p.stroke} />
    </svg>
  );
}

/** Small badge comparing a figure with the one before it. Neutral when there is nothing earlier to compare with. */
export function Delta({
  current,
  previous,
  invert = false,
  label = "vs previous period",
}: {
  current: number;
  previous: number;
  /** Set for figures where a fall is good news, such as no-shows. */
  invert?: boolean;
  label?: string;
}) {
  const pct = pctChange(current, previous);
  const flat = pct === null || pct === 0;
  const good = !flat && (pct! > 0) !== invert;
  const tone = flat
    ? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
    : good
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
      : "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300";
  const text = pct === null ? (current > 0 ? "New" : "No change") : pct === 0 ? "No change" : `${pct > 0 ? "+" : "-"}${Math.abs(pct)}%`;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
      <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold tabular-nums ${tone}`}>
        {flat ? null : (
          <svg viewBox="0 0 10 10" className="h-2 w-2 fill-current" aria-hidden="true">
            <path d={pct! > 0 ? "M5 1 L9.5 9 L0.5 9 Z" : "M5 9 L9.5 1 L0.5 1 Z"} />
          </svg>
        )}
        {text}
      </span>
      <span className="bk-muted">{pct === null && previous === 0 ? "nothing in the previous period" : label}</span>
    </span>
  );
}
