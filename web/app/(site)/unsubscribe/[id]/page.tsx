import { q1 } from "@/lib/db";
import Link from "next/link";

export const metadata = { title: "Unsubscribed", robots: { index: false } };

export default async function Unsubscribe({ params }: { params: Promise<{ id: string }> }) {
  const row = await q1<any>("UPDATE customers SET marketing_ok = false WHERE id = $1 RETURNING id", [(await params).id]);
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="bk-h1">{row ? "You are unsubscribed" : "Link not recognised"}</h1>
      <p className="bk-muted mt-2 text-sm">{row ? "You will not receive offers from this venue any more. Booking confirmations and reminders still arrive." : "This unsubscribe link is not valid."}</p>
      <Link href="/" className="bk-btn mt-6">Back to BookItLah</Link>
    </main>
  );
}
