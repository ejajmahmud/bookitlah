export default function PricingRulesPage() {
  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Smart Pricing &amp; Revenue Recovered</h1>
        <p className="text-sm text-muted-foreground">
          Dynamic peak/off-peak pricing and monthly ringgit recovered vs. BookItLah subscription
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border bg-card p-5">
          <div className="text-xs text-muted-foreground">Revenue Recovered (This Month)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-500">RM 2,340</div>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <div className="text-xs text-muted-foreground">Peak Uplift (+15%)</div>
          <div className="mt-1 text-2xl font-bold">RM 1,420</div>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <div className="text-xs text-muted-foreground">Waitlist &amp; Slot Filler</div>
          <div className="mt-1 text-2xl font-bold">RM 920</div>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-3">
        <h2 className="font-semibold">Active Dynamic Rules</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg border p-4">
            <div className="font-semibold">Peak Hours (6:00 PM - 10:00 PM)</div>
            <div className="text-xs text-muted-foreground mt-1">+15% automatic uplift when occupancy &ge; 75%</div>
          </div>
          <div className="rounded-lg border p-4">
            <div className="font-semibold">Off-Peak Fill (10:00 AM - 4:00 PM)</div>
            <div className="text-xs text-muted-foreground mt-1">-15% automatic discount when occupancy &le; 30%</div>
          </div>
        </div>
      </div>
    </div>
  );
}
