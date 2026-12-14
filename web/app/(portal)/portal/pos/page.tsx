"use client";

import { useState } from "react";

interface CartItem {
  id: string;
  name: string;
  priceMyr: number;
  qty: number;
}

const QUICK_ITEMS = [
  { id: "court-1h", name: "Futsal Court (1 hr)", priceMyr: 120 },
  { id: "badminton-1h", name: "Badminton Court (1 hr)", priceMyr: 35 },
  { id: "haircut", name: "Signature Haircut", priceMyr: 45 },
  { id: "drink-100plus", name: "100Plus Can", priceMyr: 4.5 },
  { id: "shuttle-tube", name: "Shuttlecock Tube", priceMyr: 68 },
];

export default function CounterPosPage() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"duitnow_qr" | "fpx" | "cash" | "card">("duitnow_qr");
  const [issueEinvoice, setIssueEinvoice] = useState(true);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);

  const addItem = (item: (typeof QUICK_ITEMS)[number]) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const subtotal = cart.reduce((sum, item) => sum + item.priceMyr * item.qty, 0);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    setReceiptMsg(
      `Paid RM ${subtotal.toFixed(2)} via ${paymentMethod.toUpperCase()}${
        issueEinvoice ? " • LHDN MyInvois queued" : ""
      }`
    );
    setCart([]);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Counter POS</h1>
          <p className="text-sm text-muted-foreground">
            Walk-in checkout, booking check-in, DuitNow QR &amp; LHDN e-Invoice
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-500">
          Online • Atomic Slot Lock Active
        </span>
      </div>

      {receiptMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400">
          {receiptMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-4">
          {QUICK_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => addItem(item)}
              className="rounded-xl border bg-card p-4 text-left hover:border-primary transition-colors"
            >
              <div className="font-semibold text-sm">{item.name}</div>
              <div className="mt-2 text-lg font-bold text-primary">
                RM {item.priceMyr.toFixed(2)}
              </div>
            </button>
          ))}
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-semibold text-lg">Current Order</h2>
          {cart.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tap items to add to order.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {cart.map((item) => (
                <li key={item.id} className="flex justify-between">
                  <span>
                    {item.name} �- {item.qty}
                  </span>
                  <span className="font-medium">
                    RM {(item.priceMyr * item.qty).toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t pt-4 space-y-3">
            <div className="flex justify-between font-bold text-base">
              <span>Total</span>
              <span>RM {subtotal.toFixed(2)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {(["duitnow_qr", "fpx", "cash", "card"] as const).map((method) => (
                <button
                  key={method}
                  onClick={() => setPaymentMethod(method)}
                  className={`rounded-lg border px-3 py-2 font-medium uppercase ${
                    paymentMethod === method
                      ? "border-primary bg-primary/10 text-primary"
                      : "text-muted-foreground"
                  }`}
                >
                  {method.replace("_", " ")}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={issueEinvoice}
                onChange={(e) => setIssueEinvoice(e.target.checked)}
              />
              Queue LHDN MyInvois e-Invoice
            </label>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Complete Payment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
