import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const apiKey = process.env.HITPAY_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "HITPAY_API_KEY not configured" }, { status: 500 });
  }

  const { amountMyr, venueName, slot, email, referenceNumber } = (await request.json()) as {
    amountMyr: number;
    venueName: string;
    slot: string;
    email?: string;
    referenceNumber?: string;
  };

  if (!amountMyr || amountMyr <= 0) {
    return NextResponse.json({ error: "Invalid amountMyr" }, { status: 400 });
  }

  const baseUrl = process.env.HITPAY_API_URL ?? "https://api.hit-pay.com/v1";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.bookitlah.my";

  const res = await fetch(`${baseUrl}/payment-requests`, {
    method: "POST",
    headers: {
      "X-BUSINESS-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountMyr.toFixed(2),
      currency: "MYR",
      purpose: `BookItLah Deposit - ${venueName} (${slot})`,
      email: email ?? "customer@bookitlah.my",
      reference_number: referenceNumber ?? `BKL-${Date.now()}`,
      redirect_url: `${appUrl}/checkout/success`,
      webhook: `${appUrl}/api/webhooks/payment`,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    return NextResponse.json({ error: "HitPay error", details: data }, { status: res.status });
  }

  return NextResponse.json({ ok: true, id: data.id, url: data.url });
}
