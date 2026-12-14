"use client";

import { useState } from "react";
import { Bot, Send } from "lucide-react";

export default function AiAssistantPage() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Yesterday's overview: 14 bookings, RM 1,680 revenue, 82% utilization. Ask anything about your venue data.",
    },
  ]);

  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuestion("");
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, tenantId: "arena-futsal-cheras" }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: data.answer ?? "Grounded summary ready." },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", text: "Unable to reach AI assistant." }]);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">BookItLah AI Assistant</h1>
        <p className="text-sm text-muted-foreground">
          Grounded answers from your venue&apos;s bookings, POS, and utilization data
        </p>
      </div>

      <div className="rounded-xl border bg-card flex flex-col h-[420px]">
        <div className="p-4 border-b flex items-center gap-2 font-semibold text-sm">
          <Bot className="w-4 h-4 text-primary" /> Venue Data Assistant
        </div>
        <div className="flex-1 p-4 space-y-3 overflow-y-auto text-sm">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`rounded-xl px-3.5 py-2 max-w-[80%] ${
                  m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
        </div>
        <div className="p-3 border-t flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ask()}
            placeholder="Ask: What was my peak hour yesterday?"
            className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
          />
          <button
            onClick={ask}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" /> Ask
          </button>
        </div>
      </div>
    </div>
  );
}
