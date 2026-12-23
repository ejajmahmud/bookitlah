import { Submit } from "@/components/client";
import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Unsubscribe", robots: { index: false } };
export const dynamic = "force-dynamic";

async function unsubscribeAction(fd: FormData) {
  "use server";
  const id = String(fd.get("id") ?? "").slice(0, 60);
  await q1("UPDATE customers SET marketing_ok = false WHERE id = $1 RETURNING id", [id]);
  redirect(`/unsubscribe/${id}?done=1`);
}

export default async function Unsubscribe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  const p = await sp(searchParams);
  const row = await q1<{ marketing_ok: boolean }>("SELECT marketing_ok FROM customers WHERE id = $1", [id]);
  const done = Boolean(p.done) || (row && !row.marketing_ok);
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="bk-h1">{!row ? "Link not recognised" : done ? "You are unsubscribed" : "Stop offers from this venue?"}</h1>
      <p className="bk-muted mt-2 text-sm">
        {!row ? "This unsubscribe link is not valid." : done ? "You will not receive offers from this venue any more. Booking confirmations and reminders still arrive." : "You will still get booking confirmations and reminders."}
      </p>
      {row && !done ? (
        <form action={unsubscribeAction} className="mt-6">
          <input type="hidden" name="id" value={id} />
          <Submit>Unsubscribe</Submit>
        </form>
      ) : (
        <Link href="/" className="bk-btn mt-6">Back to BookItLah</Link>
      )}
    </main>
  );
}
