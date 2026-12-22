import { hmacHex, safeEqual } from "@/lib/util";
import { handleInbound } from "@/lib/wabot";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && sp.get("hub.mode") === "subscribe" && sp.get("hub.verify_token") === expected) {
    return new Response(sp.get("hub.challenge") ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return NextResponse.json({ error: "WhatsApp is not configured" }, { status: 503 });
  const raw = await request.text();
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!safeEqual(signature, `sha256=${hmacHex(secret, raw)}`)) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const msg of change?.value?.messages ?? []) {
        const text = msg?.text?.body ?? msg?.button?.text ?? msg?.interactive?.button_reply?.title ?? "";
        if (msg?.from && text) await handleInbound(String(msg.from), String(text)).catch(() => {});
      }
    }
  }
  return NextResponse.json({ ok: true });
}
