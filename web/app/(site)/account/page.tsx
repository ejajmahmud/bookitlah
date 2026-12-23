import { Submit } from "@/components/client";
import { Badge, Card, Field, Notice, PageHeader } from "@/components/ui";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { requireUser } from "@/lib/session";
import Link from "next/link";
import { logoutAction } from "../../auth/actions";
import { changePasswordAction, resendVerifyAction, saveProfileAction } from "./actions";

export const metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Account({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await requireUser("/account");
  const u = (await q1<any>("SELECT name, email, phone, email_verified_at, (password_hash IS NOT NULL) AS has_password FROM users WHERE id = $1", [user.id]))!;
  const member = await q1("SELECT 1 FROM members WHERE user_id = $1 AND active LIMIT 1", [user.id]);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <PageHeader title="My account" sub={u.email}>
        {member ? <Link href="/portal" className="bk-btn-ghost">Back to portal</Link> : <Link href="/my" className="bk-btn-ghost">My bookings</Link>}
        <form action={logoutAction}><button className="bk-btn-ghost">Sign out</button></form>
      </PageHeader>
      <Notice ok={p.ok} err={p.err} />
      <div className="space-y-5">
        <Card title="Profile">
          <form action={saveProfileAction} className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input name="name" required minLength={2} maxLength={80} className="bk-input" defaultValue={u.name} autoComplete="name" /></Field>
            <Field label="Mobile number"><input name="phone" type="tel" className="bk-input" defaultValue={u.phone ? `+${u.phone}` : ""} autoComplete="tel" /></Field>
            <div className="sm:col-span-2"><Submit>Save profile</Submit></div>
          </form>
        </Card>
        <Card title="Email" actions={u.email_verified_at ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">Not confirmed</Badge>}>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{u.email}</p>
          {u.email_verified_at ? (
            <p className="bk-muted mt-1 text-xs">Tickets, invoices and reminders go to this address. To change it, email hello@bookitlah.my.</p>
          ) : (
            <form action={resendVerifyAction} className="mt-3">
              <p className="bk-muted mb-3 text-xs">Confirm your email so earlier bookings made with it appear in your account.</p>
              <Submit className="bk-btn-ghost">Send confirmation email</Submit>
            </form>
          )}
        </Card>
        <Card title={u.has_password ? "Change password" : "Set a password"} sub={u.has_password ? "Changing it signs you out on every device." : "You signed in with Google. Add a password to sign in with your email too."}>
          <form action={changePasswordAction} className="grid gap-4 sm:grid-cols-2">
            {u.has_password ? <Field label="Current password" className="sm:col-span-2"><input name="current" type="password" required autoComplete="current-password" className="bk-input" /></Field> : null}
            <Field label="New password" hint="At least 8 characters, with letters and numbers."><input name="next" type="password" required minLength={8} autoComplete="new-password" className="bk-input" /></Field>
            <Field label="Repeat new password"><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="bk-input" /></Field>
            <div className="sm:col-span-2"><Submit>{u.has_password ? "Change password" : "Set password"}</Submit></div>
          </form>
        </Card>
        <Card title="Your data">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">To get a copy of your data or close your account, email <a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a> from this address. We answer within 21 days, as set out in the <Link className="bk-link" href="/privacy">Privacy Policy</Link>.</p>
        </Card>
      </div>
    </main>
  );
}
