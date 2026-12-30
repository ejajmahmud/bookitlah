import { Logo, Notice } from "@/components/ui";
import { soon } from "@/lib/live";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { BUY_PLANS } from "@/lib/orders";
import { COMMISSION_CAP_CENTS, COMMISSION_PCT, PLANS } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buyAction } from "./actions";
import { BuyFields } from "./form";

export const metadata = { title: "Buy BookItLah", description: "Choose a package and pay by DuitNow QR, FPX or card. Your account and your business are set up straight after." };
export const dynamic = "force-dynamic";

export default async function Buy({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await currentUser();
  // An owner who already has a business pays from Billing.
  if (user && (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id]))) redirect("/portal/billing");
  const plan = (BUY_PLANS as readonly string[]).includes(p.plan ?? "") ? p.plan! : "pro";
  const plans = BUY_PLANS.map((id) => ({ id, name: PLANS[id].name, blurb: soon(PLANS[id].blurb), monthly: PLANS[id].monthlyCents, yearly: id === "multi" ? null : PLANS[id].yearlyCents ?? null, from: id === "multi" }));
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <ol className="hidden items-center gap-2 text-xs font-semibold text-zinc-500 sm:flex" aria-label="Steps">
          <li className="text-blue-700 dark:text-blue-300" aria-current="step">1. Package and payment</li><li aria-hidden="true">/</li>
          <li>2. Your account</li><li aria-hidden="true">/</li><li>3. Your business</li>
        </ol>
      </div>
      <h1 className="bk-h1 mt-8">Get BookItLah for your business</h1>
      <p className="bk-muted mt-1 text-sm">Choose a package and pay. Then you create your account and tell us what you run, and your booking page opens.</p>
      <div className="mt-6"><Notice ok={p.ok} err={p.err} /></div>
      <form action={buyAction}>
        <BuyFields plans={plans} plan={plan} cycle={p.cycle === "yearly" ? "yearly" : "monthly"} email={user?.email ?? ""} />
      </form>
      <p className="bk-muted mt-6 text-xs">Online bookings your customers pay for carry {COMMISSION_PCT}% commission, capped at {rm(COMMISSION_CAP_CENTS).replace(".00", "")} per outlet each month. Walk-ins, cash and counter sales carry none. By paying you accept the <Link className="bk-link" href="/terms" target="_blank">Terms of Service</Link>. Renews by invoice; cancel anytime from Billing.</p>
      <p className="bk-muted mt-3 text-xs">Already have an account? <Link className="bk-link" href="/auth/login">Sign in</Link>. Need help paying? WhatsApp or call 012-510 9716, 9am to 9pm.</p>
    </main>
  );
}
