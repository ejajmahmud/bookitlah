import { q } from "@/lib/db";

/** Record a server error so Zylax HQ can see it without reading container logs. */
export async function reportError(err: unknown, path: string) {
  try {
    const e = err as { message?: string; digest?: string };
    await q("INSERT INTO error_log (path, message, digest) VALUES ($1, $2, $3)", [path.split("?")[0].slice(0, 200), String(e?.message ?? err).slice(0, 500), String(e?.digest ?? "").slice(0, 60)]);
  } catch {
    // never let error reporting cause another error
  }
}
