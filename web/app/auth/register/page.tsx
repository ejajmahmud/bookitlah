import { googleEnabled } from "@/auth";
import { Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { orderByToken } from "@/lib/orders";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleAction, registerAction } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const business = p.as === "business";
  const launch = business && p.offer === "launch";
  const trial = business && !launch && p.trial === "1";
  const plan = ["starter", "pro", "multi"].includes(p.plan ?? "") ? p.plan : "";
  // A business account is created after its package is paid for. The paid order travels in the address.
  const token = p.order || /[?&]order=([\w-]+)/.exec(p.next ?? "")?.[1] || "";
  const order = business && token ? await orderByToken(token) : null;
  if (order && order.status !== "paid") redirect(`/buy/success?o=${order.token}`);
  const special = /[?&](offer=launch|trial=1)/.test(p.next ?? "");
  if (business && !launch && !trial && !order && !special) redirect(plan ? `/buy?plan=${plan}` : "/buy");
  const next = order ? `/onboarding?order=${order.token}` : p.next || (launch ? "/onboarding?offer=launch" : business ? `/onboarding${trial ? "?trial=1" : ""}` : "/my");
  return (
    <AuthShell
      title={launch ? "Claim your founding place" : business ? (trial ? "Start your 14-day trial" : "Create your account") : "Create your account"}
      sub={launch ? "The Pro package free for 12 months. Your venue details and the one-year agreement come next." : business ? (trial ? "No payment is needed for the trial. Your business details come next." : "Payment received. Step 2 of 3: create your account. Your business details come next.") : "Book faster and keep your tickets and invoices in one place."}
      err={p.err}
      footer={
        <>
          Already have an account?{" "}
          <Link className="bk-link" href={`/auth/login?next=${encodeURIComponent(next)}`}>
            Sign in
          </Link>
          {business ? null : (
            <>
              <br />
              Own a venue?{" "}
              <Link className="bk-link" href="/buy">
                List your business
              </Link>
            </>
          )}
        </>
      }
    >
      <form action={registerAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="as" value={business ? "business" : ""} />
        <Field label="Your name">
          <input className="bk-input" name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </Field>
        <Field label="Email">
          <input className="bk-input" type="email" name="email" autoComplete="email" required defaultValue={order?.email ?? ""} />
        </Field>
        <Field label="Mobile number" hint="For booking reminders. Optional.">
          <input className="bk-input" type="tel" name="phone" autoComplete="tel" placeholder="012-345 6789" />
        </Field>
        <Field label="Password" hint="At least 8 characters, with letters and numbers.">
          <input className="bk-input" type="password" name="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <label className="flex items-start gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input type="checkbox" name="terms" required className="mt-1" />
          <span>
            I agree to the{" "}
            <Link className="bk-link" href="/terms" target="_blank">
              Terms
            </Link>{" "}
            and{" "}
            <Link className="bk-link" href="/privacy" target="_blank">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        <Submit className="bk-btn w-full">{launch || business ? "Continue" : "Create account"}</Submit>
      </form>
      {googleEnabled ? (
        <form action={googleAction} className="mt-3">
          <input type="hidden" name="next" value={next} />
          <Submit className="bk-btn-ghost w-full">Continue with Google</Submit>
        </form>
      ) : null}
    </AuthShell>
  );
}
