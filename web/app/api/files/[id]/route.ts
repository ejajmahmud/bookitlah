import { q1 } from "@/lib/db";

// Venue photos uploaded from the portal. Ids are random and the content never changes, so it can be cached for a long time.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const f = await q1<{ mime: string; bytes: Buffer | Uint8Array }>("SELECT mime, bytes FROM files WHERE id = $1", [(await params).id]);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
