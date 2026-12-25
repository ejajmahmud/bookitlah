"use client";

import { ThemeToggle } from "@/components/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export function SiteHeader({ logo, links, cta, langForm }: { logo: ReactNode; links: { href: string; label: string }[]; cta: { href: string; label: string }; langForm: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  return (
    <header className="no-print sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        {logo}
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="Main">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active(l.href) ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-white" : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          {langForm}
          <ThemeToggle />
          <Link href={cta.href} className="bk-btn bk-btn-sm whitespace-nowrap">{cta.label}</Link>
        </div>
        <div className="ml-auto flex items-center gap-2 lg:hidden">
          <Link href={cta.href} className="bk-btn bk-btn-sm whitespace-nowrap">{cta.label}</Link>
          <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-300 text-zinc-800 dark:border-zinc-700 dark:text-zinc-100" aria-expanded={open} aria-controls="site-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M4 4l10 10M14 4L4 14" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
            </svg>
          </button>
        </div>
      </div>
      {open ? (
        <div id="site-menu" className="border-t border-zinc-200 bg-white px-4 pb-4 pt-2 sm:px-6 lg:hidden dark:border-zinc-800 dark:bg-zinc-950">
          <nav className="mx-auto flex max-w-6xl flex-col" aria-label="Main mobile">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={active(l.href) ? "page" : undefined} className={`rounded-lg px-3 py-3 text-base font-semibold ${active(l.href) ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-white" : "text-zinc-800 dark:text-zinc-200"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex items-center gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            {langForm}
            <ThemeToggle />
          </div>
        </div>
      ) : null}
    </header>
  );
}
