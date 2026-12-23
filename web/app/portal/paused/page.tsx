import { Card, PageHeader } from "@/components/ui";
import { isOperational } from "@/lib/plans";
import { portalCtx } from "@/lib/session";
import { redirect } from "next/navigation";

export const metadata = { title: "Account paused" };

export default async function Paused() {
  const ctx = await portalCtx({ allowSuspended: true });
  if (isOperational(ctx.business)) redirect("/portal");
  if (ctx.role === "owner") redirect("/portal/billing");
  return (
    <>
      <PageHeader title="This account is paused" />
      <Card className="max-w-xl">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">The subscription for {ctx.business.name} needs attention, so the portal and online booking are switched off for now. Nothing has been deleted.</p>
        <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">Please ask the owner to sign in and open Billing. For help, WhatsApp or call 012-510 9716, 9am to 9pm.</p>
      </Card>
    </>
  );
}
