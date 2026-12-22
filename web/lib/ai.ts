import Anthropic from "@anthropic-ai/sdk";
import { snapshot } from "@/lib/reports";
import { fmtTime, rm } from "@/lib/util";

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const SYSTEM = `You are the BookItLah assistant inside a venue owner's portal in Malaysia.
Answer only from the JSON data you are given. Money in the data is in sen: show it as ringgit (RM) with two decimals.
Times are minutes from midnight in Malaysia time: show them as clock times.
If the data does not contain the answer, say so plainly and say which report in the portal would show it.
Be brief and specific. Give numbers first, then at most two practical suggestions. Plain text, no markdown tables.`;

/** A written overview built straight from the numbers. Used for the daily brief and when no AI key is set. */
export function plainBrief(s: Awaited<ReturnType<typeof snapshot>>) {
  const lines = [
    `${s.business}: today so far ${s.today.bookings} bookings, ${rm(s.today.revenue)} received (${rm(s.today.online)} online, ${rm(s.today.counter)} at the counter), ${s.today.occupancy}% of slots filled.`,
    `Yesterday: ${s.yesterday.bookings} bookings, ${rm(s.yesterday.revenue)} received, ${s.yesterday.no_shows} no-shows, ${s.yesterday.cancelled} cancelled.`,
    `Last 7 days: ${rm(s.last7Days.reduce((t, d) => t + d.revenue, 0))} from ${s.last7Days.reduce((t, d) => t + d.bookings, 0)} bookings.`,
  ];
  if (s.topServices30Days[0]) lines.push(`Most booked in 30 days: ${s.topServices30Days[0].name} (${s.topServices30Days[0].bookings} bookings).`);
  const peak = [...s.busyHours30Days].sort((a, b) => b.bookings - a.bookings)[0];
  if (peak) lines.push(`Busiest hour: ${fmtTime(peak.hour * 60)}.`);
  if (s.lowStock.length) lines.push(`Low stock: ${s.lowStock.map((p) => `${p.name} (${p.stock})`).join(", ")}.`);
  if (s.upcoming[0]) lines.push(`Next booking: ${s.upcoming[0].customer ?? "Guest"} for ${s.upcoming[0].service_name} on ${s.upcoming[0].date} at ${fmtTime(s.upcoming[0].start_min)}.`);
  return lines.join("\n");
}

export async function askAssistant(business: any, outlets: any[], question: string) {
  const data = await snapshot(business, outlets);
  if (!aiConfigured()) {
    return { answer: plainBrief(data), ai: false };
  }
  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [{ role: "user", content: `Business data (JSON):\n${JSON.stringify(data)}\n\nQuestion: ${question.slice(0, 1000)}` }],
    } as any);
    if (response.stop_reason === "refusal") return { answer: "I can't help with that question. Ask me about your bookings, sales, staff or stock.", ai: true };
    const text = response.content
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("\n")
      .trim();
    return { answer: text || plainBrief(data), ai: true };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { answer: `The assistant is busy right now. Here are the numbers:\n${plainBrief(data)}`, ai: false };
    if (err instanceof Anthropic.AuthenticationError) return { answer: `The assistant key is not valid. Here are the numbers:\n${plainBrief(data)}`, ai: false };
    if (err instanceof Anthropic.APIError) return { answer: `The assistant could not answer (${err.status}). Here are the numbers:\n${plainBrief(data)}`, ai: false };
    throw err;
  }
}
