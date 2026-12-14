"use client";

import { useState } from "react";
import { Plus, Trophy } from "lucide-react";

const INITIAL_RESOURCES = [
  { id: "1", name: "Court A (FIFA Turf)", industry: "Sports", rate: "RM 90/hr", duration: "60 mins", status: "Active" },
  { id: "2", name: "Chair 1 - Aiman Hakim", industry: "Barber", rate: "RM 45", duration: "45 mins", status: "Active" },
  { id: "3", name: "VIP Rig 01 (RTX 4080)", industry: "Gaming", rate: "RM 12/hr", duration: "60 mins", status: "Active" },
  { id: "4", name: "Suite 2 - Scalp Spa", industry: "Salon", rate: "RM 120", duration: "90 mins", status: "Active" },
];

export default function ResourcesPage() {
  const [resources, setResources] = useState(INITIAL_RESOURCES);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("Sports");
  const [rate, setRate] = useState("RM 80/hr");

  const addResource = () => {
    if (!name.trim()) return;
    setResources((prev) => [
      ...prev,
      { id: String(prev.length + 1), name: name.trim(), industry, rate, duration: "60 mins", status: "Active" },
    ]);
    setName("");
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Courts, Chairs &amp; Stations</h1>
        <p className="text-sm text-muted-foreground">
          Manage bookable resources across Sports Venues, Barbershops, Gaming Centres &amp; Salons
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4 flex flex-col sm:flex-row gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New resource (e.g. Court B, Chair 3, PS5 Booth 2)..."
          className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
        />
        <select
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
          className="rounded-lg border bg-background px-3 py-2 text-sm"
        >
          <option>Sports</option>
          <option>Barber</option>
          <option>Gaming</option>
          <option>Salon</option>
        </select>
        <input
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          className="w-32 rounded-lg border bg-background px-3 py-2 text-sm"
        />
        <button
          onClick={addResource}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="w-4 h-4" /> Add
        </button>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Resource</th>
              <th className="px-4 py-3">Industry</th>
              <th className="px-4 py-3">Rate</th>
              <th className="px-4 py-3">Slot</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {resources.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-primary" /> {r.name}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{r.industry}</td>
                <td className="px-4 py-3 font-semibold">{r.rate}</td>
                <td className="px-4 py-3">{r.duration}</td>
                <td className="px-4 py-3 text-emerald-500 font-medium">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
