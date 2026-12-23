import { q, q1 } from "@/lib/db";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/util";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  phone: string;
  is_hq: boolean;
  email_verified_at: Date | null;
}

const MAX_FAILED = 8;
const LOCK_MINUTES = 15;

export function normEmail(email: string) {
  return String(email ?? "").trim().toLowerCase();
}

export async function findUserByEmail(email: string) {
  return q1<UserRow & { password_hash: string | null }>("SELECT * FROM users WHERE email = $1", [normEmail(email)]);
}

export async function createUser(input: { name: string; email: string; password?: string; phone?: string; verified?: boolean }) {
  const email = normEmail(input.email);
  if (await findUserByEmail(email)) throw new Error("EMAIL_EXISTS");
  const row = await q1<UserRow>(
    `INSERT INTO users (email, name, phone, password_hash, email_verified_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, email, name, phone, is_hq, email_verified_at`,
    [email, input.name.trim(), input.phone ?? "", input.password ? await hashPassword(input.password) : null, input.verified ? new Date() : null]
  );
  return row!;
}

/** Find or create the account behind a Google sign-in. */
export async function upsertOAuthUser(email: string, name: string) {
  const existing = await findUserByEmail(email);
  if (existing) {
    if (!existing.email_verified_at) await claimUnverified(existing.id);
    return existing;
  }
  return createUser({ name: name || email.split("@")[0], email, verified: true });
}

/** Check a password. Locks the account for a while after repeated failures. */
export async function checkLogin(email: string, password: string): Promise<UserRow | null> {
  const u = await q1<any>("SELECT * FROM users WHERE email = $1", [normEmail(email)]);
  if (!u) {
    await hashPassword(password); // keep timing similar for unknown accounts
    return null;
  }
  if (u.locked_until && new Date(u.locked_until).getTime() > Date.now()) return null;
  if (!(await verifyPassword(password, u.password_hash))) {
    // Counted in the database in one statement, so parallel guesses cannot all read the same count.
    await q(
      `UPDATE users SET locked_until = CASE WHEN failed_logins + 1 >= $2 THEN now() + ($3 || ' minutes')::interval ELSE locked_until END,
         failed_logins = CASE WHEN failed_logins + 1 >= $2 THEN 0 ELSE failed_logins + 1 END WHERE id = $1`,
      [u.id, MAX_FAILED, String(LOCK_MINUTES)]
    );
    return null;
  }
  if (u.failed_logins || u.locked_until) await q("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1", [u.id]);
  return { id: u.id, email: u.email, name: u.name, phone: u.phone, is_hq: u.is_hq, email_verified_at: u.email_verified_at };
}

export async function issueToken(userId: string, kind: "verify" | "reset", ttlMinutes: number) {
  const token = randomToken(24);
  await q("DELETE FROM auth_tokens WHERE user_id = $1 AND kind = $2", [userId, kind]);
  await q("INSERT INTO auth_tokens (token_hash, user_id, kind, expires_at) VALUES ($1, $2, $3, $4)", [
    sha256(token),
    userId,
    kind,
    new Date(Date.now() + ttlMinutes * 60_000),
  ]);
  return token;
}

/** Use up a token. Returns the user id it belonged to, or null if it is wrong or expired. */
export async function consumeToken(token: string, kind: "verify" | "reset") {
  const row = await q1<{ user_id: string }>(
    "DELETE FROM auth_tokens WHERE token_hash = $1 AND kind = $2 AND expires_at > now() RETURNING user_id",
    [sha256(String(token ?? "")), kind]
  );
  return row?.user_id ?? null;
}

export async function setPassword(userId: string, password: string) {
  await q(
    "UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL, password_changed_at = now(), email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1",
    [userId, await hashPassword(password)]
  );
}

export async function markVerified(userId: string) {
  await q("UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1", [userId]);
}

/** Sliding window rate limit backed by the database. Returns false when the caller is over the limit. */
export async function rateLimit(key: string, max: number, windowSeconds: number) {
  const since = new Date(Date.now() - windowSeconds * 1000);
  const row = await q1<{ c: number }>("SELECT COUNT(*)::int AS c FROM rate_hits WHERE key = $1 AND at > $2", [key, since]);
  if ((row?.c ?? 0) >= max) return false;
  await q("INSERT INTO rate_hits (key) VALUES ($1)", [key]);
  return true;
}

/** Change a password from the account page. A user who signed up with Google has none yet and may set one. */
export async function changePassword(userId: string, current: string, next: string) {
  const u = await q1<any>("SELECT password_hash FROM users WHERE id = $1", [userId]);
  if (!u) return false;
  if (u.password_hash && !(await verifyPassword(current, u.password_hash))) return false;
  await q("UPDATE users SET password_hash = $2, password_changed_at = now(), failed_logins = 0, locked_until = NULL WHERE id = $1", [userId, await hashPassword(next)]);
  await q("DELETE FROM auth_tokens WHERE user_id = $1 AND kind = 'reset'", [userId]);
  return true;
}

/** How many hits a key has in the window, without adding one. */
export async function rateCount(key: string, windowSeconds: number) {
  const row = await q1<{ c: number }>("SELECT COUNT(*)::int AS c FROM rate_hits WHERE key = $1 AND at > $2", [key, new Date(Date.now() - windowSeconds * 1000)]);
  return row?.c ?? 0;
}

/**
 * An account whose email was never confirmed may have been created by someone else. When the real owner of the
 * address turns up (through Google, or an invitation sent to that address), the password that was set on it is
 * removed and every session opened with it ends.
 */
export async function claimUnverified(userId: string) {
  await q("UPDATE users SET password_hash = NULL, password_changed_at = now(), email_verified_at = now(), failed_logins = 0, locked_until = NULL WHERE id = $1 AND email_verified_at IS NULL", [userId]);
  await q("DELETE FROM auth_tokens WHERE user_id = $1", [userId]);
}
