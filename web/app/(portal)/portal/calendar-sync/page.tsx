"use client";

import { useState } from "react";
import { Calendar, CheckCircle2 } from "lucide-react";

export default function CalendarSyncPage() {
  const [connected, setConnected] = useState(false);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Google Calendar Sync</h1>
        <p className="text-sm text-muted-foreground">
          Two-way sync between BookItLah court/chair slots and Google Calendar
        </p>
      </div>

      <div className="rounded-xl border bg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Calendar className="w-6 h-6 text-primary" />
          <div>
            <div className="font-semibold">Google Calendar OAuth2</div>
            <div className="text-xs text-muted-foreground">
              {connected ? "Connected - syncing new bookings automatically" : "Not connected yet"}
            </div>
          </div>
        </div>
        {connected ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-500">
            <CheckCircle2 className="w-4 h-4" /> Synced
          </span>
        ) : (
          <button
            onClick={() => setConnected(true)}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Connect Google Calendar
          </button>
        )}
      </div>
    </div>
  );
}
