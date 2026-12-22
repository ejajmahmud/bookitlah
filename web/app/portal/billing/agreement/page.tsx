import { PrintButton } from "@/components/client";
import { Card, PageHeader } from "@/components/ui";
import { q1 } from "@/lib/db";
import { portalCtx } from "@/lib/session";
import Link from "next/link";

export const metadata = { title: "Founding Venue Agreement" };

export default async function Agreement() {
  const ctx = await portalCtx({ minRole: "owner", allowSuspended: true });
  const a = await q1<any>("SELECT * FROM agreements WHERE business_id = $1 ORDER BY signed_at DESC LIMIT 1", [ctx.business.id]);
  return (
    <>
      <PageHeader title="Founding Venue Agreement"><Link href="/portal/billing" className="bk-btn-ghost">Back to billing</Link><PrintButton label="Print or save as PDF" /></PageHeader>
      <Card className="max-w-3xl">
        {a ? (
          <>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">{a.body}</p>
            <p className="bk-muted mt-6 border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800">Accepted by {a.signer_name} ({a.signer_email || "no email recorded"}) on {new Date(a.signed_at).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "long", timeStyle: "short" })}{a.ip ? ` from ${a.ip}` : ""}. Agreement version {a.version}.</p>
          </>
        ) : <p className="bk-muted text-sm">This business has no founding venue agreement on record.</p>}
      </Card>
    </>
  );
}
