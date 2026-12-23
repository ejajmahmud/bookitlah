import { Badge, Card, Empty, PageHeader, Stat, TableWrap } from "@/components/ui";
import { forecastFromBookings, type ForecastDay, type Insight, insightsFromData, loadInsightData, readiness, type Severity } from "@/lib/insights";
import { portalCtx } from "@/lib/session";
import { fmtDate, rm } from "@/lib/util";
import Link from "next/link";

export const metadata = { title: "Insights" };

const GROUPS: { severity: Severity; title: string; sub: string; tone: string; label: string }[] = [
  { severity: "action", title: "Needs action", sub: "Money already being lost or about to be.", tone: "red", label: "Act now" },
  { severity: "opportunity", title: "Opportunities", sub: "Revenue you could add with a small change.", tone: "amber", label: "Opportunity" },
  { severity: "info", title: "Good to know", sub: "Patterns in how your customers book.", tone: "blue", label: "Pattern" },
];

const PACE: Record<ForecastDay["pace"], { label: string; tone: string }> = {
  ahead: { label: "Ahead", tone: "green" },
  on_track: { label: "On track", tone: "blue" },
  behind: { label: "Behind", tone: "amber" },
  unknown: { label: "Too early to say", tone: "zinc" },
};

function InsightCard({ item, tone, label }: { item: Insight; tone: string; label: string }) {
  return (
    <article className="bk-card flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tone}>{label}</Badge>
        {item.valueCents ? <span className="bk-muted text-xs font-semibold">About {rm(item.valueCents)} at stake</span> : null}
      </div>
      <h3 className="mt-2 break-words text-base font-bold text-zinc-950 dark:text-white">{item.title}</h3>
      <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{item.detail}</p>
      {item.evidence.length ? (
        <ul className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {item.evidence.map((line) => (
            <li key={line} className="flex gap-2">
              <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-zinc-400 dark:bg-zinc-500" />
              <span className="min-w-0 break-words">{line}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {item.action ? (
        <div className="mt-auto pt-4">
          <Link href={item.action.href} className="bk-btn-ghost bk-btn-sm">
            {item.action.label}
          </Link>
        </div>
      ) : null}
    </article>
  );
}

function Forecast({ days }: { days: ForecastDay[] }) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.expected, d.confirmed)));
  return (
    <Card
      title="Next 7 days"
      sub="Usual bookings are the average of the same weekday over the last 4 weeks. Pace compares what is confirmed today with what those days had this far ahead. A guide, not a promise."
    >
      <TableWrap>
        <table className="bk-table">
          <thead>
            <tr>
              <th>Day</th>
              <th className="text-right">Confirmed</th>
              <th className="text-right">Usual</th>
              <th className="hidden w-1/3 sm:table-cell"><span className="sr-only">Confirmed against usual</span></th>
              <th>Pace</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td className="whitespace-nowrap font-semibold">{fmtDate(d.date).replace(/,? \d{4}$/, "")}</td>
                <td className="text-right tabular-nums">{d.confirmed}</td>
                <td className="text-right tabular-nums">{d.pace === "unknown" && d.expected === 0 ? "n/a" : `about ${Math.round(d.expected)}`}</td>
                <td className="hidden sm:table-cell">
                  <div className="relative h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" role="img" aria-label={`${d.confirmed} confirmed against about ${Math.round(d.expected)} usual`}>
                    <div className="absolute inset-y-0 left-0 rounded-full bg-blue-200 dark:bg-blue-950" style={{ width: `${Math.round((d.expected / max) * 100)}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full bg-blue-600" style={{ width: `${Math.round((d.confirmed / max) * 100)}%` }} />
                  </div>
                </td>
                <td><Badge tone={PACE[d.pace].tone}>{PACE[d.pace].label}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </Card>
  );
}

export default async function Insights() {
  const ctx = await portalCtx({ minRole: "manager" });
  const data = await loadInsightData(ctx.business, ctx.outlet);
  const insights = insightsFromData(data);
  const forecast = forecastFromBookings(data.today, data.bookings);
  const ready = readiness(data);
  const atStake = insights.filter((i) => i.severity !== "info").reduce((s, i) => s + (i.valueCents ?? 0), 0);
  const count = (s: Severity) => insights.filter((i) => i.severity === s).length;

  return (
    <>
      <PageHeader title="Insights" sub={`What ${ctx.outlet.name}'s own bookings, payments and stock are telling you. Worked out from your data each time you open this page.`} />

      {insights.length ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Needs action" value={count("action")} />
          <Stat label="Opportunities" value={count("opportunity")} />
          <Stat label="Estimated at stake" value={rm(atStake)} hint="Sum of the estimates below" />
          <Stat label="Bookings studied" value={ready.bookings} hint="Last 8 weeks" />
        </div>
      ) : null}

      {!ready.ready ? (
        <div className="mt-5">
          <Empty title={insights.length ? "More insights are on the way" : "Your insights are on the way"}>
            <p>
              Patterns such as quiet hours, peak hours and no-show hotspots need about {ready.needed} bookings to be reliable. You have {ready.bookings} in the last 8 weeks, so {ready.needed - ready.bookings} more will do it.
            </p>
            <p className="mt-3">
              <Link href="/portal/bookings/new" className="bk-btn bk-btn-sm">Add a booking</Link>
            </p>
          </Empty>
        </div>
      ) : null}

      {ready.ready && !insights.length ? (
        <div className="mt-5">
          <Empty title="Nothing needs your attention">
            We studied {ready.bookings} bookings from the last 8 weeks and found no unpaid balances, no-show hotspots, stock risks or pricing gaps. Check back next week.
          </Empty>
        </div>
      ) : null}

      {GROUPS.map((g) => {
        const items = insights.filter((i) => i.severity === g.severity);
        if (!items.length) return null;
        return (
          <section key={g.severity} className="mt-6" aria-labelledby={`insights-${g.severity}`}>
            <div className="mb-3">
              <h2 id={`insights-${g.severity}`} className="bk-h2">{g.title}</h2>
              <p className="bk-muted mt-0.5 text-xs">{g.sub}</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((item) => (
                <InsightCard key={item.id} item={item} tone={g.tone} label={g.label} />
              ))}
            </div>
          </section>
        );
      })}

      <div className="mt-6">
        <Forecast days={forecast} />
      </div>
    </>
  );
}
