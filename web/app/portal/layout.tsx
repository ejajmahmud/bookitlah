import { AutoSelect, ThemeToggle } from "@/components/client";
import { Badge, Logo } from "@/components/ui";
import { hasFeature, isOperational, planOf, trialDaysLeft } from "@/lib/plans";
import { atLeast, portalCtx } from "@/lib/session";
import Link from "next/link";
import { logoutAction } from "../auth/actions";
import { NAV } from "./nav";
import { stopImpersonatingAction, switchOutletAction } from "./shell-actions";
import { Sidebar } from "./sidebar";

export const metadata = { title: { default: "Portal", template: "%s | BookItLah portal" }, robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const ctx = await portalCtx({ allowSuspended: true });
  const b = ctx.business;
  const items = NAV.filter((n) => !n.minRole || atLeast(ctx, n.minRole)).map((n) => ({ href: n.href, label: n.label, group: n.group, locked: Boolean(n.feature && !hasFeature(b, n.feature)) }));
  const left = trialDaysLeft(b);
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <Sidebar items={items} brand={<Logo href="/portal" />} />
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-zinc-200 bg-white/95 px-4 pl-24 backdrop-blur sm:px-6 lg:pl-6 dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="flex min-w-0 items-center gap-3">
            {ctx.outlets.length > 1 ? (
              <form action={switchOutletAction}><AutoSelect name="outlet" value={ctx.outlet.id} label="Outlet" options={ctx.outlets.map((o) => ({ value: o.id, label: o.name }))} /></form>
            ) : (
              <span className="truncate text-sm font-bold text-zinc-950 dark:text-white">{ctx.outlet.name}</span>
            )}
            <Badge tone="blue">{planOf(b).name}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <a href={`/v/${ctx.outlet.slug}`} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost bk-btn-sm hidden sm:inline-flex">Booking page</a>
            <ThemeToggle />
            <span className="hidden text-right text-xs leading-tight md:block">
              <span className="block font-semibold text-zinc-900 dark:text-white">{ctx.user.name || ctx.user.email}</span>
              <span className="bk-muted capitalize">{ctx.impersonating ? "Zylax HQ" : ctx.role}</span>
            </span>
            <form action={logoutAction}><button className="bk-btn-ghost bk-btn-sm">Sign out</button></form>
          </div>
        </header>
        {ctx.impersonating ? (
          <form action={stopImpersonatingAction} className="no-print flex items-center justify-between gap-3 bg-amber-100 px-6 py-2 text-sm font-semibold text-amber-900">
            <span>Zylax HQ is viewing {b.name}. Every action is recorded in the audit log.</span>
            <button className="underline">Return to HQ</button>
          </form>
        ) : null}
        {b.status === "trial" && isOperational(b) ? (
          <div className="no-print bg-blue-600 px-6 py-2 text-sm font-semibold text-white">
            {left} day{left === 1 ? "" : "s"} left in your free trial. {atLeast(ctx, "owner") ? <Link href="/portal/billing" className="underline">Choose a package</Link> : null}
          </div>
        ) : null}
        {b.status === "past_due" ? <div className="no-print bg-amber-100 px-6 py-2 text-sm font-semibold text-amber-900">An invoice is due. <Link href="/portal/billing" className="underline">Pay now</Link> to keep your account active.</div> : null}
        {!isOperational(b) ? <div className="no-print bg-red-100 px-6 py-2 text-sm font-semibold text-red-900">This account is paused. Online booking is off until the subscription is paid. <Link href="/portal/billing" className="underline">Go to billing</Link></div> : null}
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
        <footer className="no-print bk-muted mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-6 pb-8 text-xs">
          <span>&copy; {new Date().getFullYear()} BookItLah. All rights reserved.</span>
          <span>Built by Zylax Technologies · Support 012-510 9716, 9am to 9pm</span>
        </footer>
      </div>
    </div>
  );
}
