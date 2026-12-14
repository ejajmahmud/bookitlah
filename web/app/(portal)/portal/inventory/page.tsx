export default function InventoryPage() {
  const items = [
    { sku: "DRK-100P", name: "100Plus Can (325ml)", stock: 48, threshold: 12, price: "RM 4.50" },
    { sku: "SHT-YONEX", name: "Yonex Shuttlecock Tube", stock: 3, threshold: 5, price: "RM 68.00" },
    { sku: "POM-MATTE", name: "Matte Hair Clay (100g)", stock: 14, threshold: 5, price: "RM 38.00" },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Inventory &amp; Low-Stock Alerts</h1>
        <p className="text-sm text-muted-foreground">
          Real-time stock levels synced with Counter POS
        </p>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => {
              const low = item.stock <= item.threshold;
              return (
                <tr key={item.sku}>
                  <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                  <td className="px-4 py-3 font-medium">{item.name}</td>
                  <td className="px-4 py-3">{item.stock}</td>
                  <td className="px-4 py-3">{item.price}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        low
                          ? "bg-rose-500/10 text-rose-500"
                          : "bg-emerald-500/10 text-emerald-500"
                      }`}
                    >
                      {low ? "Low Stock" : "Healthy"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
