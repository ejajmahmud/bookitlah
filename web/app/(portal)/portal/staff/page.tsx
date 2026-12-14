export default function StaffPage() {
  const staff = [
    { id: "1", name: "Aiman Hakim", role: "Senior Barber", commissionRate: "35%", monthSales: "RM 6,420" },
    { id: "2", name: "Mei Ling", role: "Counter & Cashier", commissionRate: "5%", monthSales: "RM 14,200" },
    { id: "3", name: "Ariff Danial", role: "Court Marshal", commissionRate: "10%", monthSales: "RM 8,950" },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Staff &amp; Commissions</h1>
        <p className="text-sm text-muted-foreground">
          Role-based access, shift commissions, and monthly payroll summary
        </p>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Commission</th>
              <th className="px-4 py-3">Month Sales</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{s.role}</td>
                <td className="px-4 py-3">{s.commissionRate}</td>
                <td className="px-4 py-3 font-semibold">{s.monthSales}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
