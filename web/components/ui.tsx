import Link from "next/link";
import type { ReactNode } from "react";

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2 text-lg font-bold tracking-tight ${light ? "text-white" : "text-zinc-950 dark:text-white"}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-sm font-extrabold text-white">B</span>
      <span>
        BookIt<span className={light ? "text-blue-300" : "text-blue-600 dark:text-blue-400"}>Lah</span>
      </span>
    </Link>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div>
        <h1 className="bk-h1">{title}</h1>
        {sub ? <p className="bk-muted mt-1 text-sm">{sub}</p> : null}
      </div>
      {children ? <div className="no-print flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Card({ title, sub, children, className = "", actions }: { title?: string; sub?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`bk-card ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="bk-h2">{title}</h2>
            {sub ? <p className="bk-muted mt-0.5 text-xs">{sub}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, extra }: { label: string; value: ReactNode; hint?: string; extra?: ReactNode }) {
  return (
    <div className="bk-card flex flex-col">
      <div className="bk-muted text-[11px] font-semibold uppercase tracking-wide sm:text-xs">{label}</div>
      <div className="mt-1 break-words text-xl font-bold text-zinc-950 sm:text-2xl dark:text-white">{value}</div>
      {hint ? <div className="bk-muted mt-1 text-xs">{hint}</div> : null}
      {extra ? <div className="mt-auto pt-3">{extra}</div> : null}
    </div>
  );
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  red: "bg-red-50 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900",
  blue: "bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-900",
  zinc: "bg-zinc-100 text-zinc-700 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700",
};

export function Badge({ children, tone = "zinc" }: { children: ReactNode; tone?: keyof typeof TONES | string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone] ?? TONES.zinc}`}>{children}</span>;
}

const STATUS_TONE: Record<string, string> = {
  confirmed: "blue",
  checked_in: "green",
  completed: "green",
  paid: "green",
  active: "green",
  pending: "amber",
  trial: "amber",
  past_due: "amber",
  unpaid: "amber",
  due: "amber",
  refund_due: "amber",
  cancelled: "zinc",
  expired: "zinc",
  refunded: "zinc",
  no_show: "red",
  suspended: "red",
  failed: "red",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "zinc"}>{status.replace(/_/g, " ")}</Badge>;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="bk-label">{label}</span>
      {children}
      {hint ? <span className="bk-muted mt-1 block text-xs">{hint}</span> : null}
    </label>
  );
}

export function Notice({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  return (
    <div
      role={err ? "alert" : "status"}
      className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
        err
          ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
      }`}
    >
      {err ?? ok}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 px-6 py-10 text-center dark:border-zinc-700">
      <p className="font-semibold text-zinc-800 dark:text-zinc-200">{title}</p>
      {children ? <div className="bk-muted mt-1 text-sm">{children}</div> : null}
    </div>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="relative -mx-2 overflow-x-auto px-2">{children}</div>;
}

/** Horizontal bar list, used for simple charts without a charting library. */
export function Bars({ rows, format }: { rows: { label: string; value: number }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 text-xs">
          <div className="w-20 shrink-0 truncate text-zinc-600 sm:w-24 dark:text-zinc-400">{r.label}</div>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.round((r.value / max) * 100)}%` }} />
          </div>
          <div className="w-20 shrink-0 text-right font-semibold text-zinc-800 sm:w-24 dark:text-zinc-200">{format ? format(r.value) : r.value}</div>
        </div>
      ))}
    </div>
  );
}
