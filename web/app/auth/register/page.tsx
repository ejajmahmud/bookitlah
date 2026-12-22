import { googleEnabled } from "@/auth";
import { Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import Link from "next/link";
import { googleAction, registerAction } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const business = p.as === "business";
  const launch = business && p.offer === "launch";
  const next = p.next || (launch ? "/onboarding?offer=launch" : business ? "/onboarding" : "/my");
  return (
    <AuthShell
      title={launch ? "Claim your founding place" : business ? "Start your 14-day free trial" : "Create your account"}
      sub={launch ? "The Pro package free for 12 months. Your venue details and the one-year agreement come next." : business ? "No setup fee, and you can cancel anytime. Your venue details come next." : "Book faster and keep your tickets and invoices in one place."}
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
              <Link className="bk-link" href="/auth/register?as=business">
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
          <input className="bk-input" type="email" name="email" autoComplete="email" required />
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
        <Submit className="bk-btn w-full">{launch ? "Continue" : business ? "Start free trial" : "Create account"}</Submit>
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
