"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export interface SideItem {
  href: string;
  label: string;
  group: string;
  locked: boolean;
}

const EVENT = "bkl-nav";

/** The menu button in the portal top bar. Shown only where the sidebar is a drawer. */
export function MenuButton() {
  return (
    <button type="button" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-300 text-zinc-800 lg:hidden dark:border-zinc-700 dark:text-zinc-100" aria-label="Open menu" aria-controls="portal-nav" onClick={() => window.dispatchEvent(new Event(EVENT))}>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 5h14M2 9h14M2 13h14" /></svg>
    </button>
  );
}

export function Sidebar({ items, brand }: { items: SideItem[]; brand: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener(EVENT, toggle);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(EVENT, toggle);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const groups = [...new Set(items.map((i) => i.group))];
  const active = (href: string) => (href === "/portal" ? path === "/portal" : path === href || path.startsWith(`${href}/`));
  return (
    <>
      {open ? <div className="fixed inset-0 z-40 bg-zinc-950/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" /> : null}
      <aside id="portal-nav" className={`no-print fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-zinc-200 bg-white transition-transform duration-200 lg:z-30 lg:w-64 lg:translate-x-0 dark:border-zinc-800 dark:bg-zinc-950 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
          {brand}
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 lg:hidden dark:text-zinc-300 dark:hover:bg-zinc-900" aria-label="Close menu" onClick={() => setOpen(false)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" /></svg>
          </button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-4" aria-label="Portal">
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">{g}</p>
              <ul className="space-y-0.5">
                {items.filter((i) => i.group === g).map((i) => (
                  <li key={i.href}>
                    <Link
                      href={i.locked ? "/portal/billing?upgrade=1" : i.href}
                      onClick={() => setOpen(false)}
                      aria-current={active(i.href) ? "page" : undefined}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold lg:py-2 ${active(i.href) ? "bg-blue-600 text-white" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"}`}
                    >
                      <span>{i.label}</span>
                      {i.locked ? <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">Upgrade</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
