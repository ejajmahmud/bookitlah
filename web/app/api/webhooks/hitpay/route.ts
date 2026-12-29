import { q1 } from "@/lib/db";
import { outletKeysStored, platformKeys, settlePayment, verifyHitpaySignature } from "@/lib/payments";
import { NextResponse } from "next/server";

// HitPay calls this for each payment. The address is set per payment request, so other systems
// on the same HitPay account are not affected.
export async function POST(request: Request) {
  const scope = new URL(request.url).searchParams.get("o") ?? "";
  const params = new URLSearchParams(await request.text());
  const keys = scope === "platform" ? platformKeys() : outletKeysStored(await q1("SELECT * FROM outlets WHERE id = $1", [scope]));
  if (!keys) return NextResponse.json({ error: "Unknown gateway" }, { status: 404 });
  if (!verifyHitpaySignature(params, keys.salt)) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  const pay = await q1<any>("SELECT * FROM payments WHERE id = $1", [params.get("reference_number") ?? ""]);
  if (!pay) return NextResponse.json({ ok: true, ignored: "unknown reference" });
  // The payment must belong to the gateway that signed this call, and the amount must match.
  if (scope === "platform" ? pay.purpose !== "subscription" && pay.purpose !== "order" : pay.outlet_id !== scope) return NextResponse.json({ error: "Reference mismatch" }, { status: 400 });
  const amount = Math.round(Number(params.get("amount") ?? "0") * 100);
  if (params.get("status") === "completed" && amount >= pay.amount_cents && (params.get("currency") ?? "MYR").toUpperCase() === "MYR") {
    await settlePayment(pay.id, params.get("payment_id") ?? "", params.get("payment_type") ?? "");
  } else if (params.get("status") === "failed") {
    await q1("UPDATE payments SET status = 'failed' WHERE id = $1 AND status = 'pending' RETURNING id", [pay.id]);
  }
  return NextResponse.json({ ok: true });
}
