export default function InvoicesPage() {
  const invoices = [
    { id: "INV-2026-0841", customer: "Amirul Hakim", amount: "RM 120.00", status: "Paid (HitPay)", method: "DuitNow QR" },
    { id: "INV-2026-0842", customer: "Siti Nurhaliza", amount: "RM 45.00", status: "Paid (POS)", method: "Cash" },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Invoices &amp; Receipts</h1>
        <p className="text-sm text-muted-foreground">
          BookItLah built-in invoicing, receipts, and payment records
        </p>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Invoice ID</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td className="px-4 py-3 font-mono text-xs">{inv.id}</td>
                <td className="px-4 py-3 font-medium">{inv.customer}</td>
                <td className="px-4 py-3 text-muted-foreground">{inv.method}</td>
                <td className="px-4 py-3 font-semibold">{inv.amount}</td>
                <td className="px-4 py-3">{inv.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
