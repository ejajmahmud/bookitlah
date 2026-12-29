import { industryOf } from "@/lib/industries";
import { AutoSelect, Dropdown, ThemeToggle } from "@/components/client";
import { Badge, Logo } from "@/components/ui";
import { unreadCount } from "@/lib/notifications";
import { hasFeature, isOperational, planOf, trialDaysLeft } from "@/lib/plans";
import { atLeast, portalCtx } from "@/lib/session";
import Link from "next/link";
import { logoutAction } from "../auth/actions";
import { NAV } from "./nav";
import { stopImpersonatingAction, switchOutletAction } from "./shell-actions";
import { MenuButton, Sidebar } from "./sidebar";

export const metadata = { title: { default: "Portal", template: "%s | BookItLah portal" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const ctx = await portalCtx({ allowSuspended: true });
  const b = ctx.business;
  // The menu speaks the language of the outlet's industry, and leaves out what that industry does not use.
  const ind = industryOf(ctx.outlet);
  const word: Record<string, string> = { "/portal/bookings": ind.bookings, "/portal/customers": ind.customers, "/portal/services": `Services and ${ind.units.toLowerCase()}` };
  const items = NAV.filter((n) => (!n.minRole || atLeast(ctx, n.minRole)) && (!n.only || (n.only === "events" ? Boolean((ind as any).events) : Boolean((ind as any).rental)))).map((n) => ({ href: n.href, label: word[n.href] ?? n.label, group: n.group, locked: Boolean(n.feature && !hasFeature(b, n.feature)) }));
  const left = trialDaysLeft(b);
  const unread = await unreadCount(b.id, ctx.outlets.map((o) => o.id)).catch(() => 0);
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white">Skip to content</a>
      <Sidebar items={items} brand={<Logo href="/portal" />} />
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-zinc-200 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-zinc-800 dark:bg-zinc-950/95">
          <MenuButton />
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {ctx.outlets.length > 1 ? (
              <form action={switchOutletAction} className="min-w-0"><AutoSelect name="outlet" value={ctx.outlet.id} label="Outlet" options={ctx.outlets.map((o) => ({ value: o.id, label: o.name }))} /></form>
            ) : (
              <span className="truncate text-sm font-bold text-zinc-950 dark:text-white">{ctx.outlet.name}</span>
            )}
            <span className="hidden shrink-0 sm:inline-flex"><Badge tone="blue">{planOf(b).name}</Badge></span>
          </div>
          <a href={`/v/${ctx.outlet.slug}`} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost bk-btn-sm hidden whitespace-nowrap md:inline-flex">Booking page</a>
          <span className="hidden sm:block"><ThemeToggle /></span>
          <Link href="/portal/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications" className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
            {unread > 0 ? <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-zinc-950">{unread > 9 ? "9+" : unread}</span> : null}
          </Link>
          <Dropdown
            label="Account menu"
            summary={<>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{(ctx.user.name || ctx.user.email).slice(0, 1).toUpperCase()}</span>
              <span className="hidden max-w-[10rem] truncate md:inline">{ctx.user.name || ctx.user.email}</span>
            </>}
          >
              <div className="border-b border-zinc-100 px-3 pb-2 pt-1 dark:border-zinc-800">
                <p className="truncate text-sm font-bold text-zinc-950 dark:text-white">{ctx.user.name || ctx.user.email}</p>
                <p className="bk-muted truncate text-xs">{ctx.user.email}</p>
                <p className="bk-muted mt-1 text-xs capitalize">{ctx.impersonating ? "Zylax HQ" : ctx.role} · {planOf(b).name}</p>
              </div>
              <Link href="/account" className="block rounded-lg px-3 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">My account</Link>
              <a href={`/v/${ctx.outlet.slug}`} target="_blank" rel="noopener noreferrer" className="block rounded-lg px-3 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800">Open booking page</a>
              <div className="flex items-center justify-between px-3 py-2 text-sm font-semibold text-zinc-800 sm:hidden dark:text-zinc-200"><span>Theme</span><ThemeToggle /></div>
              <form action={logoutAction}><button className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950">Sign out</button></form>
          </Dropdown>
        </header>
        {ctx.impersonating ? (
          <form action={stopImpersonatingAction} className="no-print flex items-center justify-between gap-3 bg-amber-100 px-4 py-2 sm:px-6 text-sm font-semibold text-amber-900">
            <span>Zylax HQ is viewing {b.name}. Every action is recorded in the audit log.</span>
            <button className="bk-pill">Return to HQ</button>
          </form>
        ) : null}
        {ctx.user.verified === false && !ctx.impersonating ? <div className="no-print bg-zinc-900 px-4 py-2 text-sm font-semibold text-white sm:px-6">Confirm your email address so invoices and alerts reach you. <Link href="/account" className="bk-pill">Send the confirmation email</Link></div> : null}
        {b.status === "trial" && isOperational(b) ? (
          <div className="no-print bg-blue-600 px-4 py-2 sm:px-6 text-sm font-semibold text-white">
            {left} day{left === 1 ? "" : "s"} left in your free trial. {atLeast(ctx, "owner") ? <Link href="/portal/billing" className="bk-pill">Choose a package</Link> : null}
          </div>
        ) : null}
        {b.status === "past_due" ? <div className="no-print bg-amber-100 px-4 py-2 sm:px-6 text-sm font-semibold text-amber-900">An invoice is due. <Link href="/portal/billing" className="bk-pill">Pay now</Link> to keep your account active.</div> : null}
        {!isOperational(b) ? <div className="no-print bg-red-100 px-4 py-2 sm:px-6 text-sm font-semibold text-red-900">This account is paused. Online booking is off until the subscription is paid. <Link href="/portal/billing" className="bk-pill">Go to billing</Link></div> : null}
        <main id="content" className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
        <footer className="no-print bk-muted mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 pb-8 text-xs sm:px-6">
          <span>&copy; {new Date().getFullYear()} BookItLah. All rights reserved.</span>
          <span>Built by Zylax Technologies · Support 012-510 9716, 9am to 9pm</span>
        </footer>
      </div>
    </div>
  );
}
