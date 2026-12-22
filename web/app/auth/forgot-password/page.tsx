import { Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import Link from "next/link";
import { forgotAction } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Forgot password" };

export default async function ForgotPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  return (
    <AuthShell
      title="Forgot your password?"
      sub="Enter your email and we will send a link to set a new one."
      ok={p.ok}
      err={p.err}
      footer={
        <Link className="bk-link" href="/auth/login">
          Back to sign in
        </Link>
      }
    >
      <form action={forgotAction} className="space-y-4">
        <Field label="Email">
          <input className="bk-input" type="email" name="email" autoComplete="email" required />
        </Field>
        <Submit className="bk-btn w-full">Send reset link</Submit>
      </form>
    </AuthShell>
  );
}
