"use client";

import { Download } from "lucide-react";

const ROWS = [
  { date: "2026-12-14", venue: "Arena Futsal Cheras", bookings: 14, revenueMyr: 1680, depositsMyr: 420 },
  { date: "2026-12-13", venue: "Arena Futsal Cheras", bookings: 18, revenueMyr: 2160, depositsMyr: 540 },
  { date: "2026-12-12", venue: "Arena Futsal Cheras", bookings: 11, revenueMyr: 1320, depositsMyr: 330 },
];

export default function ReportsPage() {
  const exportCsv = () => {
    const header = "Date,Venue,Bookings,Revenue (MYR),Deposits (MYR)\n";
    const body = ROWS.map((r) => `${r.date},${r.venue},${r.bookings},${r.revenueMyr},${r.depositsMyr}`).join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bookitlah-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports &amp; CSV Export</h1>
          <p className="text-sm text-muted-foreground">Daily revenue, HitPay deposits, and utilization</p>
        </div>
        <button
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Venue</th>
              <th className="px-4 py-3">Bookings</th>
              <th className="px-4 py-3">Revenue</th>
              <th className="px-4 py-3">HitPay Deposits</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {ROWS.map((r) => (
              <tr key={r.date}>
                <td className="px-4 py-3 font-mono text-xs">{r.date}</td>
                <td className="px-4 py-3 font-medium">{r.venue}</td>
                <td className="px-4 py-3">{r.bookings}</td>
                <td className="px-4 py-3 font-semibold">RM {r.revenueMyr.toFixed(2)}</td>
                <td className="px-4 py-3">RM {r.depositsMyr.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
