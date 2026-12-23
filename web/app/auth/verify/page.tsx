import { Submit } from "@/components/client";
import { type Search, sp } from "@/lib/form";
import { redirect } from "next/navigation";
import { verifyToken } from "../actions";
import { AuthShell } from "../shell";

export const metadata = { title: "Confirm your email", robots: { index: false } };

async function confirmAction(fd: FormData) {
  "use server";
  const ok = await verifyToken(String(fd.get("token") ?? "").slice(0, 200));
  redirect(`/go?${ok ? "ok=" + encodeURIComponent("Email confirmed. Thank you.") : "err=" + encodeURIComponent("That confirmation link has expired or was already used.")}`);
}

// The email link opens this page; the address is only confirmed when the person presses the button.
// Mail scanners that open links automatically therefore cannot confirm an address on someone's behalf.
export default async function Verify({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  if (!p.token) redirect("/go");
  return (
    <AuthShell title="Confirm your email" sub="Press the button to confirm this email address for your BookItLah account.">
      <form action={confirmAction}>
        <input type="hidden" name="token" value={p.token} />
        <Submit className="bk-btn w-full">Confirm my email</Submit>
      </form>
    </AuthShell>
  );
}
