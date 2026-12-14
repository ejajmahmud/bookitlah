import crypto from "node:crypto";

export interface User {
  id: string;
  email: string;
  name: string;
  password: string;
  role: "hq_admin" | "owner" | "staff" | "customer";
}

const users: User[] = [
  {
    id: "1",
    email: "support@zylax.com.my",
    name: "Zylax Support",
    password: "Zylax@Support2026!",
    role: "hq_admin",
  },
  {
    id: "2",
    email: "dr@zylax.com.my",
    name: "Dr. Zylax",
    password: "Zylax@Dr2026!",
    role: "hq_admin",
  },
  {
    id: "3",
    email: "haffiz@zylax.com.my",
    name: "Haffiz",
    password: "Zylax@Haffiz2026!",
    role: "hq_admin",
  },
];

const resetTokens = new Map<string, { email: string; expiresAt: number }>();

export async function getUserFromDb(email: string, password: string): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  const find = users.find((user) => user.email === normalized && user.password === password);
  return find || null;
}

export async function createUser(name: string, email: string, password: string): Promise<User> {
  const normalized = email.trim().toLowerCase();
  if (users.some((u) => u.email === normalized)) {
    throw new Error("EMAIL_EXISTS");
  }
  const user: User = {
    id: String(users.length + 1),
    email: normalized,
    name: name.trim(),
    password,
    role: "owner",
  };
  users.push(user);
  return user;
}

export function createResetToken(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  if (!users.some((u) => u.email === normalized)) return null;
  const token = crypto.randomBytes(24).toString("hex");
  resetTokens.set(token, { email: normalized, expiresAt: Date.now() + 3600_000 });
  return token;
}

export function resetPasswordWithToken(token: string, newPassword: string): boolean {
  const entry = resetTokens.get(token);
  if (!entry || entry.expiresAt < Date.now()) return false;
  const user = users.find((u) => u.email === entry.email);
  if (!user) return false;
  user.password = newPassword;
  resetTokens.delete(token);
  return true;
}
