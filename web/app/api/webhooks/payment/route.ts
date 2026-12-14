import crypto from "node:crypto";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const salt = process.env.HITPAY_WEBHOOK_SALT ?? "";

  if (!salt) {
    return NextResponse.json({ error: "HITPAY_WEBHOOK_SALT not configured" }, { status: 500 });
  }

  const params = new URLSearchParams(rawBody);
  const receivedHmac = params.get("hmac") ?? "";
  const entries = Array.from(params.entries())
    .filter(([k]) => k !== "hmac")
    .sort(([a], [b]) => a.localeCompare(b));

  const source = entries.map(([k, v]) => `${k}${v}`).join("");
  const expected = crypto.createHmac("sha256", salt).update(source).digest("hex");

  const valid =
    receivedHmac.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(receivedHmac), Buffer.from(expected));

  if (!valid) {
    return NextResponse.json({ error: "Invalid HitPay HMAC" }, { status: 401 });
  }

  return NextResponse.json({
    ok: true,
    referenceNumber: params.get("reference_number"),
    status: params.get("status"),
  });
}
