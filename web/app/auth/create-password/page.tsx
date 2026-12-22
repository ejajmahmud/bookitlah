import { Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { redirect } from "next/navigation";
import { resetAction } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Set a new password" };

export default async function CreatePasswordPage({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  if (!p.token) redirect("/auth/forgot-password");
  return (
    <AuthShell title="Set a new password" sub="Choose a password you do not use anywhere else." err={p.err}>
      <form action={resetAction} className="space-y-4">
        <input type="hidden" name="token" value={p.token} />
        <Field label="New password" hint="At least 8 characters, with letters and numbers.">
          <input className="bk-input" type="password" name="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Repeat new password">
          <input className="bk-input" type="password" name="confirm" autoComplete="new-password" required minLength={8} />
        </Field>
        <Submit className="bk-btn w-full">Save password</Submit>
      </form>
    </AuthShell>
  );
}
