"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/v2/explore", label: "Explore" },
  { href: "/v2/business", label: "For venues" },
  { href: "/v2/pricing", label: "Pricing" },
  { href: "/v2/launch", label: "Founding offer" },
];

const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  search: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-3.8-3.8",
  tag: "M3 12V4h8l10 10-8 8zM7.5 8.5h.01",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
};

export function NavLinks() {
  const path = usePathname();
  return (
    <ul className="hidden items-center gap-1 lg:flex">
      {LINKS.map((l) => {
        const on = path.startsWith(l.href);
        return (
          <li key={l.href}>
            <Link href={l.href} aria-current={on ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-black/[0.07] text-zinc-950 dark:bg-white/15 dark:text-white" : "text-zinc-700 hover:bg-black/5 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"}`}>{l.label}</Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Tab bar on phones and tablets. It steps aside on a booking page, where the Book button takes its place. */
export function TabBar({ account }: { account: { href: string; label: string } }) {
  const path = usePathname();
  if (path.startsWith("/v2/v/")) return null;
  const tabs = [
    { href: "/v2", label: "Home", icon: "home", on: path === "/v2" },
    { href: "/v2/explore", label: "Explore", icon: "search", on: path.startsWith("/v2/explore") },
    { href: "/v2/pricing", label: "Pricing", icon: "tag", on: path.startsWith("/v2/pricing") },
    { href: account.href, label: account.label, icon: "user", on: false },
  ] as const;
  return (
    <nav aria-label="Quick links" className="v2-tabbar fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
      <ul className="v2-glass mx-auto grid max-w-sm grid-cols-4 rounded-full p-1.5">
        {tabs.map((x) => (
          <li key={x.label}>
            <Link href={x.href} aria-current={x.on ? "page" : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold ${x.on ? "bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400" : "text-zinc-600 dark:text-zinc-300"}`}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[x.icon]} /></svg>
              {x.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
