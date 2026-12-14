export default function ZylaxHqPage() {
  const tenants = [
    { name: "Arena Futsal Cheras", category: "Sports", plan: "Pro", mrr: "RM 299", health: 92, status: "Active" },
    { name: "Kingsman Barber KL", category: "Barber", plan: "Starter", mrr: "RM 149", health: 85, status: "Active" },
    { name: "Respawn Gaming Cyberjaya", category: "Gaming", plan: "Pro", mrr: "RM 299", health: 54, status: "Past due" },
  ];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Zylax HQ - SaaS Control</h1>
        <p className="text-sm text-muted-foreground">
          Multi-tenant subscription billing, health scores, and platform MRR
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Active Tenants</div>
          <div className="mt-1 text-2xl font-bold">3</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">Monthly Recurring Revenue</div>
          <div className="mt-1 text-2xl font-bold">RM 747</div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="text-xs text-muted-foreground">LHDN e-Invoices Queued</div>
          <div className="mt-1 text-2xl font-bold">128</div>
        </div>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Business</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">MRR</th>
              <th className="px-4 py-3">Health</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {tenants.map((t) => (
              <tr key={t.name}>
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{t.category}</td>
                <td className="px-4 py-3">{t.plan}</td>
                <td className="px-4 py-3">{t.mrr}</td>
                <td className="px-4 py-3">{t.health}%</td>
                <td className="px-4 py-3">{t.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
