import { redirect } from "next/navigation";

export function str(fd: FormData, key: string, max = 300) {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

export function int(fd: FormData, key: string, fallback = 0) {
  const n = Number(String(fd.get(key) ?? "").trim());
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export function bool(fd: FormData, key: string) {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** Finish a server action by returning to a page with a status message. */
export function back(path: string, msg: { ok?: string; err?: string } = {}): never {
  const url = new URL(path, "http://x");
  url.searchParams.delete("ok");
  url.searchParams.delete("err");
  if (msg.ok) url.searchParams.set("ok", msg.ok);
  if (msg.err) url.searchParams.set("err", msg.err);
  redirect(`${url.pathname}${url.search}`);
}

export type Search = Promise<Record<string, string | string[] | undefined>>;

export async function sp(searchParams: Search) {
  const raw = await searchParams;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
  return out;
}
