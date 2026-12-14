"use client";

import { useState } from "react";
import { MessageCircle, Send, Sparkles } from "lucide-react";

const INITIAL_MSGS = [
  { from: "bot", text: "BookItLah Boss Mode ready. Try: 'morning brief', 'revenue', 'fill', or 'block court 2 8pm'." },
];

export default function WhatsAppPortalPage() {
  const [msgs, setMsgs] = useState(INITIAL_MSGS);
  const [input, setInput] = useState("");

  const handleSend = () => {
    const q = input.trim();
    if (!q) return;
    const lower = q.toLowerCase();
    let reply = "Command logged. Webhook active at /api/webhooks/whatsapp.";
    if (lower.includes("brief")) reply = "Yesterday: 14 bookings, RM 1,680 revenue, 82% court utilization.";
    else if (lower.includes("revenue")) reply = "This month: RM 18,450 total (RM 2,340 recovered via Smart Waitlist & Slot Filler).";
    else if (lower.includes("fill")) reply = "Sent quiet-hour 15% off WhatsApp blast to 28 recent customers for 3PM-5PM slots.";
    else if (lower.includes("block")) reply = "Slot blocked and synced with Counter POS & online marketplace.";
    setMsgs((prev) => [...prev, { from: "me", text: q }, { from: "bot", text: reply }]);
    setInput("");
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">WhatsApp Bot &amp; Boss Mode</h1>
        <p className="text-sm text-muted-foreground">
          Customer DuitNow booking bot, Smart Waitlist auto-offers, and Boss on WhatsApp commands
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border bg-card flex flex-col h-[420px]">
          <div className="p-4 border-b flex items-center gap-2 font-semibold text-sm">
            <MessageCircle className="w-4 h-4 text-emerald-500" /> Boss on WhatsApp Simulator
          </div>
          <div className="flex-1 p-4 space-y-3 overflow-y-auto text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`rounded-xl px-3.5 py-2 max-w-[80%] ${
                    m.from === "me" ? "bg-primary text-primary-foreground" : "bg-muted"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>
          <div className="p-3 border-t flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="Type: morning brief, revenue, fill..."
              className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <button
              onClick={handleSend}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Sparkles className="w-4 h-4 text-amber-500" /> Automation Rules
          </div>
          <div className="space-y-3 text-xs text-muted-foreground">
            <div className="rounded-lg border p-3">
              <div className="font-semibold text-foreground">Smart Waitlist</div>
              Auto-offers cancelled slots to waitlisted players via WhatsApp.
            </div>
            <div className="rounded-lg border p-3">
              <div className="font-semibold text-foreground">Quiet-Hour Slot Filler</div>
              Sends targeted off-peak promos when utilization drops below 30%.
            </div>
            <div className="rounded-lg border p-3">
              <div className="font-semibold text-foreground">Win-Back Nudges</div>
              Re-engages customers inactive for 21+ days.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
