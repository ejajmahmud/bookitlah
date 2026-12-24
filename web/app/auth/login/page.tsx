import { googleEnabled } from "@/auth";
import { Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { currentUser } from "@/lib/session";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleAction, loginAction } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  if (await currentUser()) redirect("/go");
  const next = p.next || "/go";
  return (
    <AuthShell
      title="Sign in"
      sub="One sign-in for customers and venue teams. We take you to the right place."
      ok={p.ok}
      err={p.err ?? (p.error ? "Sign-in failed. Please try again." : undefined)}
      footer={
        <>
          New here?{" "}
          <Link className="bk-link" href={`/auth/register?next=${encodeURIComponent(next)}`}>
            Create an account
          </Link>
        </>
      }
    >
      <form action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email">
          <input className="bk-input" type="email" name="email" autoComplete="email" required />
        </Field>
        <Field label="Password">
          <input className="bk-input" type="password" name="password" autoComplete="current-password" required />
        </Field>
        <div className="text-right text-sm">
          <Link className="bk-link" href="/auth/forgot-password">
            Forgot password?
          </Link>
        </div>
        <Submit className="bk-btn w-full">Sign in</Submit>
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
