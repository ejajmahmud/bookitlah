import { Logo } from "@/components/ui";
import { getLang, LANGS, tr } from "@/lib/i18n";
import { currentUser } from "@/lib/session";
import Link from "next/link";
import { setLangAction } from "@/app/(site)/actions";
import { LangSelect } from "@/app/(site)/lang-select";
import { SiteHeader } from "./site-header";

export const metadata = { robots: { index: false } };

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [lang, user] = await Promise.all([getLang(), currentUser()]);
  const t = tr(lang);
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white">Skip to content</a>
      <SiteHeader
        logo={<Logo href="/v2" />}
        links={[
          { href: "/v2/explore", label: t("nav_explore") },
          { href: "/v2/pricing", label: t("nav_pricing") },
          { href: "/v2/business", label: t("nav_business") },
          { href: "/v2/launch", label: "Founding offer" },
        ]}
        cta={user ? { href: "/go", label: t("nav_my") } : { href: "/auth/login", label: t("nav_signin") }}
        langForm={<form action={setLangAction}><LangSelect value={lang} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} /></form>}
      />
      <div id="content" className="flex-1">{children}</div>
      <footer className="no-print bk-band border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <Logo />
            <p className="bk-muted mt-3 text-sm">{t("footer_tag")}</p>
            <p className="bk-muted mt-3 text-xs">By Zylax Technologies, Kuala Lumpur</p>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Customers</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><Link href="/v2/explore" className="hover:text-blue-600">Find a venue</Link></li>
              <li><Link href="/v2/explore?category=sports" className="hover:text-blue-600">Sports venues</Link></li>
              <li><Link href="/v2/explore?category=barber" className="hover:text-blue-600">Barbershops</Link></li>
              <li><Link href="/v2/explore?category=gaming" className="hover:text-blue-600">Gaming centres</Link></li>
              <li><Link href="/v2/explore?category=salon" className="hover:text-blue-600">Salons</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Business</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><Link href="/v2/business" className="hover:text-blue-600">What you get</Link></li>
              <li><Link href="/v2/pricing" className="hover:text-blue-600">Packages and pricing</Link></li>
              <li><Link href="/v2/launch" className="hover:text-blue-600">Founding venue offer</Link></li>
              <li><Link href="/auth/register?as=business" className="hover:text-blue-600">Start free trial</Link></li>
              <li><Link href="/auth/login" className="hover:text-blue-600">Owner sign in</Link></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-bold text-zinc-950 dark:text-white">Talk to us</p>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400">
              <li><a href="mailto:hello@bookitlah.my" className="hover:text-blue-600">hello@bookitlah.my</a></li>
              <li><a href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">012-510 9716</a></li>
              <li><a href="https://wa.me/60176604771" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">017-660 4771</a></li>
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
