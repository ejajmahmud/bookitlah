import { ThemeToggle } from "@/components/client";
import { Logo } from "@/components/ui";
import { getLang, LANGS, tr } from "@/lib/i18n";
import { currentUser } from "@/lib/session";
import Link from "next/link";
import { setLangAction } from "./actions";
import { LangSelect } from "./lang-select";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [lang, user] = await Promise.all([getLang(), currentUser()]);
  const t = tr(lang);
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-semibold text-zinc-700 md:flex dark:text-zinc-300" aria-label="Main">
            <Link href="/explore" className="hover:text-blue-600">{t("nav_explore")}</Link>
            <Link href="/pricing" className="hover:text-blue-600">{t("nav_pricing")}</Link>
            <Link href="/business" className="hover:text-blue-600">{t("nav_business")}</Link>
          </nav>
          <div className="flex items-center gap-2">
            <form action={setLangAction} className="hidden sm:block">
              <LangSelect value={lang} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} />
            </form>
            <ThemeToggle />
            {user ? (
              <Link href="/go" className="bk-btn bk-btn-sm">{t("nav_my")}</Link>
            ) : (
              <Link href="/auth/login" className="bk-btn bk-btn-sm">{t("nav_signin")}</Link>
            )}
          </div>
        </div>
        <nav className="flex items-center justify-center gap-6 border-t border-zinc-100 py-2 text-xs font-semibold text-zinc-700 md:hidden dark:border-zinc-800 dark:text-zinc-300" aria-label="Main mobile">
          <Link href="/explore">{t("nav_explore")}</Link>
          <Link href="/pricing">{t("nav_pricing")}</Link>
          <Link href="/business">{t("nav_business")}</Link>
        </nav>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div>
            <Logo />
            <p className="bk-muted mt-3 text-sm">{t("footer_tag")}</p>
            <p className="bk-muted mt-3 text-xs">By Zylax Technologies, Kuala Lumpur</p>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Customers</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><Link href="/explore" className="hover:text-blue-600">Find a venue</Link></li>
              <li><Link href="/explore?category=sports" className="hover:text-blue-600">Sports venues</Link></li>
              <li><Link href="/explore?category=barber" className="hover:text-blue-600">Barbershops</Link></li>
              <li><Link href="/explore?category=gaming" className="hover:text-blue-600">Gaming centres</Link></li>
              <li><Link href="/explore?category=salon" className="hover:text-blue-600">Salons</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Business</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><Link href="/business" className="hover:text-blue-600">What you get</Link></li>
              <li><Link href="/pricing" className="hover:text-blue-600">Packages and pricing</Link></li>
              <li><Link href="/launch" className="hover:text-blue-600">Founding venue offer</Link></li>
              <li><Link href="/auth/register?as=business" className="hover:text-blue-600">Start free trial</Link></li>
              <li><Link href="/auth/login" className="hover:text-blue-600">Owner sign in</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Talk to us</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><a href="mailto:hello@bookitlah.my" className="hover:text-blue-600">hello@bookitlah.my</a></li>
              <li><a href="tel:+60125109716" className="hover:text-blue-600">012-510 9716</a></li>
              <li><a href="tel:+60176604771" className="hover:text-blue-600">017-660 4771</a></li>
              <li>WhatsApp support, 9am to 9pm</li>
              <li><Link href="/contact" className="hover:text-blue-600">Contact form</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-zinc-200 dark:border-zinc-800">
          <div className="bk-muted mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs sm:px-6">
            <span>&copy; {new Date().getFullYear()} BookItLah. Built by Zylax Technologies.</span>
            <span className="flex gap-4">
              <Link href="/terms" className="hover:text-blue-600">Terms</Link>
              <Link href="/privacy" className="hover:text-blue-600">Privacy</Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
