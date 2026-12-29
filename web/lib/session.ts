import { auth } from "@/auth";
import { q, q1 } from "@/lib/db";
import { type Feature, hasFeature, isOperational } from "@/lib/plans";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export type Role = "staff" | "manager" | "owner";
const RANK: Record<Role, number> = { staff: 1, manager: 2, owner: 3 };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  isHq: boolean;
  verified?: boolean;
}

export async function currentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const u = session?.user;
  if (!u?.id) return null;
  return { id: u.id, email: u.email, name: u.name, isHq: Boolean(u.isHq), verified: Boolean((u as any).verified) };
}

export async function requireUser(next = "/portal"): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  return u;
}

export async function requireHq(): Promise<SessionUser> {
  const u = await requireUser("/hq");
  if (!u.isHq) redirect("/portal");
  return u;
}

export interface PortalCtx {
  user: SessionUser;
  business: any;
  role: Role;
  member: any | null;
  outlets: any[];
  outlet: any;
  impersonating: boolean;
}

interface CtxOpts {
  minRole?: Role;
  feature?: Feature;
  /** Allow the page even when the subscription is suspended (billing page). */
  allowSuspended?: boolean;
}

/**
 * Resolve the signed-in user's business, role and current outlet.
 * Every portal page and server action must go through this: it is the tenant boundary.
 */
export async function portalCtx(opts: CtxOpts = {}): Promise<PortalCtx> {
  const user = await requireUser("/portal");
  const jar = await cookies();

  let business: any = null;
  let member: any = null;
  let role: Role = "staff";
  let impersonating = false;

  const imp = jar.get("bkl_imp")?.value;
  if (imp && user.isHq) {
    business = await q1("SELECT * FROM businesses WHERE id = $1", [imp]);
    if (business) {
      role = "owner";
      impersonating = true;
    }
  }

  if (!business) {
    const memberships = await q<any>(
      `SELECT m.*, b.id AS b_id FROM members m JOIN businesses b ON b.id = m.business_id
       WHERE m.user_id = $1 AND m.active ORDER BY m.created_at`,
      [user.id]
    );
    if (memberships.length === 0) redirect(user.isHq ? "/hq" : "/onboarding");
    const wanted = jar.get("bkl_biz")?.value;
    member = memberships.find((m) => m.business_id === wanted) ?? memberships[0];
    business = await q1("SELECT * FROM businesses WHERE id = $1", [member.business_id]);
    role = (member.role as Role) in RANK ? (member.role as Role) : "staff";
  }

  // Bought but not paid for yet: the owner finishes at checkout, everyone else waits.
  if (business.status === "unpaid" && !opts.allowSuspended) redirect(role === "owner" ? "/checkout" : "/portal/paused");
  if (opts.minRole && RANK[role] < RANK[opts.minRole]) redirect(isOperational(business) ? "/portal?denied=1" : "/portal/paused");
  if (!opts.allowSuspended && !isOperational(business)) redirect(role === "owner" ? "/portal/billing" : "/portal/paused");
  if (opts.feature && !hasFeature(business, opts.feature)) redirect(`/portal/billing?upgrade=${opts.feature}`);

  let outlets = await q<any>("SELECT * FROM outlets WHERE business_id = $1 ORDER BY created_at", [business.id]);
  // Staff and managers tied to one outlet only ever see that outlet.
  if (member?.outlet_id && role !== "owner") outlets = outlets.filter((o) => o.id === member.outlet_id);
  if (outlets.length === 0) redirect("/onboarding");
  const wantedOutlet = jar.get("bkl_outlet")?.value;
  const outlet = outlets.find((o) => o.id === wantedOutlet) ?? outlets[0];

  return { user, business, role, member, outlets, outlet, impersonating };
}

export function atLeast(ctx: PortalCtx, role: Role) {
  return RANK[ctx.role] >= RANK[role];
}

export async function clientIp() {
  const h = await headers();
  return (h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "").trim();
}

export async function audit(ctx: { user: SessionUser; business?: any } | null, action: string, detail = "", businessId?: string) {
  await q("INSERT INTO audit_log (business_id, user_id, actor, action, detail, ip) VALUES ($1, $2, $3, $4, $5, $6)", [
    businessId ?? ctx?.business?.id ?? null,
    ctx?.user.id ?? null,
    ctx?.user.email ?? "system",
    action,
    detail.slice(0, 500),
    await clientIp().catch(() => ""),
  ]).catch(() => {});
}
