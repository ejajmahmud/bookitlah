import { Logo } from "@/components/ui";
import { currentUser } from "@/lib/session";
import type { Metadata } from "next";
import Link from "next/link";
import "./v2.css";

export const metadata: Metadata = { title: "BookItLah", robots: { index: false } };

const LINKS = [
  { href: "/explore", label: "Explore" },
  { href: "/business", label: "For venues" },
  { href: "/pricing", label: "Pricing" },
  { href: "/launch", label: "Founding offer" },
];

function TabIcon({ name }: { name: "home" | "search" | "tag" | "user" }) {
  const p = {
    home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
    search: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-3.8-3.8",
    tag: "M3 12V4h8l10 10-8 8zM7.5 8.5h.01",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
  }[name];
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={p} />
    </svg>
  );
}

export default async function V2Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const account = user ? { href: "/go", label: "My account" } : { href: "/auth/login", label: "Sign in" };
  return (
    <div className="v2">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white">Skip to content</a>

      {/* Floating capsule navigation */}
      <header className="v2-nav sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
        <nav aria-label="Main" className="v2-glass mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full pl-4 pr-2 sm:h-16 sm:pl-6 sm:pr-2.5">
          <Logo href="/v2" />
          <ul className="hidden items-center gap-1 lg:flex">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 transition-colors hover:bg-black/5 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white">{l.label}</Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-1.5">
            <Link href={account.href} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-black/5 sm:inline-flex dark:text-zinc-300 dark:hover:bg-white/10">{account.label}</Link>
            <Link href="/auth/register?as=business" className="v2-btn !min-h-10 !px-4 !text-sm sm:!min-h-11 sm:!px-5">Start free trial</Link>
          </div>
        </nav>
      </header>

      <div id="content">{children}</div>

      <footer className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12">
        <div className="v2-card grid grid-cols-2 gap-8 p-6 sm:p-10 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <Logo href="/v2" />
            <p className="v2-sub mt-3 text-sm leading-relaxed">Bookings, counter sales and staff in one system, for any venue that sells time.</p>
            <p className="v2-sub mt-3 text-xs">By Zylax Technologies, Kuala Lumpur</p>
          </div>
          <div className="text-sm">
            <p className="mb-3 font-bold">Customers</p>
            <ul className="v2-sub space-y-2">
              <li><Link href="/explore" className="hover:text-blue-600">Find a venue</Link></li>
              <li><Link href="/explore?category=sports" className="hover:text-blue-600">Sports venues</Link></li>
              <li><Link href="/explore?category=barber" className="hover:text-blue-600">Barbershops</Link></li>
              <li><Link href="/explore?category=gaming" className="hover:text-blue-600">Gaming centres</Link></li>
              <li><Link href="/explore?category=salon" className="hover:text-blue-600">Salons</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-3 font-bold">Business</p>
            <ul className="v2-sub space-y-2">
              <li><Link href="/business" className="hover:text-blue-600">What you get</Link></li>
              <li><Link href="/pricing" className="hover:text-blue-600">Packages and pricing</Link></li>
              <li><Link href="/launch" className="hover:text-blue-600">Founding venue offer</Link></li>
              <li><Link href="/auth/register?as=business" className="hover:text-blue-600">Start free trial</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-3 font-bold">Talk to us</p>
            <ul className="v2-sub space-y-2">
              <li><a href="mailto:hello@bookitlah.my" className="hover:text-blue-600">hello@bookitlah.my</a></li>
              <li><a href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">012-510 9716</a></li>
              <li><a href="https://wa.me/60176604771" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">017-660 4771</a></li>
              <li><Link href="/contact" className="hover:text-blue-600">Contact form</Link></li>
            </ul>
          </div>
        </div>
        <div className="v2-sub flex flex-wrap items-center justify-between gap-2 px-2 pt-5 text-xs">
          <span>&copy; {new Date().getFullYear()} BookItLah. Built by Zylax Technologies.</span>
          <span className="flex gap-4">
            <Link href="/terms" className="hover:text-blue-600">Terms</Link>
            <Link href="/privacy" className="hover:text-blue-600">Privacy</Link>
          </span>
        </div>
      </footer>

      {/* Tab bar on phones and tablets, as an app would have */}
      <nav aria-label="Quick links" className="v2-tabbar fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <ul className="v2-glass mx-auto grid max-w-sm grid-cols-4 rounded-full p-1.5">
          {([
            { href: "/v2", label: "Home", icon: "home" },
            { href: "/explore", label: "Explore", icon: "search" },
            { href: "/pricing", label: "Pricing", icon: "tag" },
            { href: account.href, label: user ? "Account" : "Sign in", icon: "user" },
          ] as const).map((x, k) => (
            <li key={x.label}>
              <Link href={x.href} className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold ${k === 0 ? "bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400" : "text-zinc-600 dark:text-zinc-300"}`}>
                <TabIcon name={x.icon} />
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
