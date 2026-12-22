"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export interface SideItem {
  href: string;
  label: string;
  group: string;
  locked: boolean;
}

export function Sidebar({ items, brand }: { items: SideItem[]; brand: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const groups = [...new Set(items.map((i) => i.group))];
  const active = (href: string) => (href === "/portal" ? path === "/portal" : path.startsWith(href));
  return (
    <>
      <button type="button" className="bk-btn-ghost bk-btn-sm fixed left-3 top-3 z-50 lg:hidden" aria-expanded={open} aria-controls="portal-nav" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      {open ? <div className="fixed inset-0 z-30 bg-zinc-950/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" /> : null}
      <aside id="portal-nav" className={`no-print fixed inset-y-0 left-0 z-40 w-64 overflow-y-auto border-r border-zinc-200 bg-white transition-transform lg:translate-x-0 dark:border-zinc-800 dark:bg-zinc-950 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center border-b border-zinc-200 px-5 pl-20 lg:pl-5 dark:border-zinc-800">{brand}</div>
        <nav className="space-y-5 p-4" aria-label="Portal">
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-widest text-zinc-400">{g}</p>
              <ul className="space-y-0.5">
                {items.filter((i) => i.group === g).map((i) => (
                  <li key={i.href}>
                    <Link
                      href={i.locked ? `/portal/billing?upgrade=1` : i.href}
                      onClick={() => setOpen(false)}
                      aria-current={active(i.href) ? "page" : undefined}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold ${
                        active(i.href) ? "bg-blue-600 text-white" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      }`}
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
