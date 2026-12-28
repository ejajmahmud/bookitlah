import { Notice, PageHeader } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { atLeast, portalCtx } from "@/lib/session";
import Link from "next/link";
import { saleAction } from "./actions";
import { Register } from "./register";

export const metadata = { title: "Counter POS" };

export default async function Pos({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx();
  const oid = ctx.outlet.id;
  const [products, services, passes, members] = await Promise.all([
    q<any>("SELECT id, name, price_cents, stock FROM products WHERE outlet_id = $1 AND active ORDER BY name", [oid]),
    q<any>("SELECT id, name, price_cents FROM services WHERE outlet_id = $1 AND active ORDER BY sort, name", [oid]),
    q<any>("SELECT id, name, price_cents FROM passes WHERE outlet_id = $1 AND active ORDER BY name", [oid]),
    q<any>("SELECT id, name FROM members WHERE business_id = $1 AND active ORDER BY name", [ctx.business.id]),
  ]);
  const b = p.booking
    ? await q1<any>(
        `SELECT b.id, b.code, b.service_name, b.price_cents, b.paid_cents, c.name, c.phone, c.email FROM bookings b LEFT JOIN customers c ON c.id = b.customer_id
         WHERE b.code = $1 AND b.outlet_id = $2 AND b.status IN ('confirmed','checked_in','completed') AND b.paid_cents < b.price_cents AND b.event_id IS NULL`,
        [p.booking.toUpperCase(), oid]
      )
    : null;
  return (
    <>
      <PageHeader title="Counter POS" sub="Ring up products, services and booking balances.">
        <Link className="bk-btn" href="/portal/bookings/new">Walk-in for a court or time slot</Link>
      </PageHeader>
      <p className="bk-muted mb-4 text-sm">Selling a court, chair or station for a set time? Use the walk-in button, so the slot comes off the calendar. A service added here is recorded as a sale only and does not hold a slot.</p>
      <Notice ok={p.ok} err={p.err} />
      {p.receipt ? <p className="mb-5 text-sm"><Link className="bk-btn-ghost" href={`/invoice/${p.receipt}`} target="_blank">Open receipt to print</Link></p> : null}
      <Register
        counterQr={ctx.outlet.duitnow_qr ?? ""}
        key={p.receipt ?? p.booking ?? "new"}
        action={saleAction}
        canAdjust={atLeast(ctx, "manager")}
        members={members}
        products={products.map((x) => ({ kind: "product" as const, id: x.id, name: x.name, cents: x.price_cents, stock: x.stock }))}
        services={services.map((x) => ({ kind: "service" as const, id: x.id, name: x.name, cents: x.price_cents }))}
        passes={passes.map((x) => ({ kind: "pass" as const, id: x.id, name: x.name, cents: x.price_cents }))}
        booking={b ? { kind: "booking", id: b.id, name: `Balance for booking ${b.code} (${b.service_name})`, cents: b.price_cents - b.paid_cents, customer: { name: b.name ?? "", phone: b.phone ? `+${b.phone}` : "", email: b.email ?? "" } } : null}
      />
    </>
  );
}
