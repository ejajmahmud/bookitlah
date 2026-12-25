import { Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/client";
import { getLang, LANGS } from "@/lib/i18n";
import { currentUser } from "@/lib/session";
import Link from "next/link";
import { setLangAction } from "./actions";
import { LangSelect } from "./lang-select";
import { NavLinks, TabBar } from "./nav";
import "./v2.css";

export default async function V2Layout({ children }: { children: React.ReactNode }) {
  const [lang, user] = await Promise.all([getLang(), currentUser()]);
  const account = user ? { href: "/go", label: "My account" } : { href: "/auth/login", label: "Sign in" };
  return (
    <div className="v2">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white">Skip to content</a>

      {/* Floating capsule navigation */}
      <header className="v2-nav no-print sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
        <nav aria-label="Main" className="v2-glass mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full pl-4 pr-2 sm:h-16 sm:pl-6 sm:pr-2.5">
          <Logo href="/" />
          <NavLinks />
          <div className="flex items-center gap-1.5">
            <Link href={account.href} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-black/5 sm:inline-flex dark:text-zinc-300 dark:hover:bg-white/10">{account.label}</Link>
            <Link href="/auth/register?as=business" className="v2-btn !min-h-10 !px-4 !text-sm sm:!min-h-11 sm:!px-5">Start free trial</Link>
          </div>
        </nav>
      </header>

      <div id="content">{children}</div>

      <footer className="no-print mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-12">
        <div className="v2-card grid grid-cols-2 gap-8 p-6 sm:p-10 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <Logo href="/" />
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
          <span className="flex flex-wrap items-center gap-4">
            <form action={setLangAction}><LangSelect value={lang} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} /></form>
            <ThemeToggle />
            <Link href="/terms" className="hover:text-blue-600">Terms</Link>
            <Link href="/privacy" className="hover:text-blue-600">Privacy</Link>
          </span>
        </div>
      </footer>

      <TabBar account={{ href: account.href, label: user ? "Account" : "Sign in" }} />
    </div>
  );
}
