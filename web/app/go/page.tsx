import { q1 } from "@/lib/db";
import { type Search, sp } from "@/lib/form";
import { currentUser } from "@/lib/session";
import { redirect } from "next/navigation";

// Sends a signed-in user to the right home: the portal for venue teams, HQ for Zylax, bookings for customers.
export default async function Go({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const qs = p.ok ? `?ok=${encodeURIComponent(p.ok)}` : p.err ? `?err=${encodeURIComponent(p.err)}` : "";
  const user = await currentUser();
  if (!user) redirect(`/auth/login${qs}`);
  const member = await q1("SELECT 1 FROM members WHERE user_id = $1 AND active LIMIT 1", [user.id]);
  if (member) redirect(`/portal${qs}`);
  if (user.isHq) redirect(`/hq${qs}`);
  redirect(`/my${qs}`);
}
