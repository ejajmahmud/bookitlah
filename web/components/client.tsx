"use client";

import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function Submit({ children, className = "bk-btn", confirm }: { children: ReactNode; className?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Working..." : children}
    </button>
  );
}

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="bk-btn-ghost bk-btn-sm"
      aria-label="Switch between light and dark theme"
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("bkl-theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      <span className="dark:hidden">Dark</span>
      <span className="hidden dark:inline">Light</span>
    </button>
  );
}

/** A select that submits its form as soon as the value changes. */
export function AutoSelect({ name, value, options, label }: { name: string; value: string; options: { value: string; label: string }[]; label: string }) {
  return (
    <select name={name} defaultValue={value} aria-label={label} className="bk-input !w-auto !py-1.5 text-xs" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" className="bk-btn-ghost no-print" onClick={() => window.print()}>
      {label}
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="bk-btn-ghost bk-btn-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

/** A dropdown built on <details> that also closes on Escape or a click outside it. */
export function Dropdown({ summary, children, label }: { summary: ReactNode; children: ReactNode; label: string }) {
  return (
    <details
      className="group relative shrink-0"
      ref={(el) => {
        if (!el) return;
        const close = (e: Event) => {
          if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
        };
        document.addEventListener("click", close);
        document.addEventListener("keydown", close);
        return () => {
          document.removeEventListener("click", close);
          document.removeEventListener("keydown", close);
        };
      }}
    >
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-zinc-300 px-2.5 text-sm font-semibold text-zinc-800 dark:border-zinc-700 dark:text-zinc-100 [&::-webkit-details-marker]:hidden" aria-label={label}>
        {summary}
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="transition-transform group-open:rotate-180"><path d="M2 4l4 4 4-4" /></svg>
      </summary>
      <div className="absolute right-0 top-11 z-30 w-64 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">{children}</div>
    </details>
  );
}
