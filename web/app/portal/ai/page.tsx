import { Submit } from "@/components/client";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { aiConfigured, plainBrief } from "@/lib/ai";
import { type Search, sp } from "@/lib/form";
import { snapshot } from "@/lib/reports";
import { portalCtx } from "@/lib/session";
import { cookies } from "next/headers";
import { askAction } from "../biz-actions";

export const metadata = { title: "AI Assistant" };

const IDEAS = ["How did yesterday compare with the day before?", "Which hours are quiet enough for an off-peak price?", "What should I restock this week?", "Which service earns the most?"];

export default async function Ai({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const ctx = await portalCtx({ minRole: "manager", feature: "ai" });
  const raw = (await cookies()).get("bkl_ai")?.value;
  let last: { q: string; a: string } | null = null;
  try { last = raw ? JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) : null; } catch {}
  const brief = plainBrief(await snapshot(ctx.business, ctx.outlets));
  const on = aiConfigured();
  return (
    <>
      <PageHeader title="AI Assistant" sub="Ask about your own bookings, sales, staff and stock." />
      <Notice err={p.err} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Ask a question" actions={on ? <Badge tone="green">Assistant on</Badge> : <Badge tone="amber">Numbers only</Badge>}>
          <form action={askAction} className="space-y-3">
            <textarea name="q" required minLength={3} maxLength={1000} rows={3} className="bk-input" placeholder="How busy were we last weekend?" aria-label="Your question" defaultValue={last?.q ?? ""} />
            <Submit>Ask</Submit>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {IDEAS.map((i) => <form key={i} action={askAction}><input type="hidden" name="q" value={i} /><button className="rounded-full border border-zinc-300 px-3 py-1 text-xs font-semibold text-zinc-700 hover:border-blue-600 dark:border-zinc-700 dark:text-zinc-300">{i}</button></form>)}
          </div>
          {last ? (
            <div className="mt-5 rounded-xl bg-blue-50 p-4 dark:bg-blue-950">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-800 dark:text-blue-300">{last.q}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">{last.a}</p>
            </div>
          ) : null}
          {!on ? <p className="bk-muted mt-4 text-xs">The written assistant is being switched on for your account. Until then every question returns the overview on the right, built directly from your figures.</p> : <p className="bk-muted mt-4 text-xs">Answers come from summary figures of your own business only. Check important numbers against Reports.</p>}
        </Card>
        <Card title="Today's overview"><p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">{brief}</p></Card>
      </div>
    </>
  );
}
