export type UserRole = "customer" | "staff" | "owner" | "hq_admin";

const ROLE_HIERARCHY: Record<UserRole, number> = {
  customer: 1,
  staff: 2,
  owner: 3,
  hq_admin: 4,
};

export function hasRole(userRole: UserRole | null | undefined, required: UserRole): boolean {
  if (!userRole) return false;
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[required];
}

export function canAccessPortal(role: UserRole | null | undefined): boolean {
  return hasRole(role, "staff");
}

export function canAccessHQ(role: UserRole | null | undefined): boolean {
  return role === "hq_admin";
}
