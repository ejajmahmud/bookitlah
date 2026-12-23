import { Logo, Notice } from "@/components/ui";
import type { ReactNode } from "react";

export function AuthShell({ title, sub, ok, err, children, footer }: { title: string; sub: string; ok?: string; err?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="bk-deep relative hidden bg-zinc-950 lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/venues/badminton.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Logo light />
          <div>
            <p className="max-w-md text-3xl font-bold leading-tight text-white">Bookings, counter sales and staff in one system.</p>
            <p className="mt-3 max-w-md text-sm text-zinc-300">For sports venues, barbershops, gaming centres and salons. By Zylax Technologies, Kuala Lumpur.</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center bg-white px-6 py-10 dark:bg-zinc-950">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="bk-h1">{title}</h1>
          <p className="bk-muted mb-6 mt-1 text-sm">{sub}</p>
          <Notice ok={ok} err={err} />
          {children}
          {footer ? <div className="bk-muted mt-6 text-center text-sm">{footer}</div> : null}
        </div>
      </div>
    </main>
  );
}
