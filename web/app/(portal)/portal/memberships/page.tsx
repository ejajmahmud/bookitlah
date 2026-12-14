import { Award, MessageCircle, Star } from "lucide-react";

const PACKAGES = [
  { name: "10-Hour Futsal Pass", industry: "Sports", price: "RM 750", activeMembers: 24 },
  { name: "Monthly Unlimited Cut", industry: "Barber", price: "RM 120/mo", activeMembers: 41 },
  { name: "50-Hour Esports Bundle", industry: "Gaming", price: "RM 450", activeMembers: 63 },
  { name: "Scalp & Keratin Club", industry: "Salon", price: "RM 399/mo", activeMembers: 19 },
];

export default function MembershipsPage() {
  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Packages, Memberships &amp; Win-Back</h1>
        <p className="text-sm text-muted-foreground">
          Recurring passes, 21-day win-back WhatsApp nudges, and automated Google Review requests
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {PACKAGES.map((p) => (
          <div key={p.name} className="rounded-xl border bg-card p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{p.industry}</span>
              <span className="inline-flex items-center gap-1 text-primary font-semibold">
                <Award className="w-3.5 h-3.5" /> {p.activeMembers} active
              </span>
            </div>
            <div className="font-bold text-base">{p.name}</div>
            <div className="text-lg font-bold text-primary">{p.price}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <MessageCircle className="w-4 h-4 text-emerald-500" /> Win-Back Nudges
          </div>
          <p className="text-xs text-muted-foreground">
            Automatically sends a RM 10 off WhatsApp voucher to customers inactive for 21+ days.
          </p>
        </div>
        <div className="rounded-xl border bg-card p-5 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Star className="w-4 h-4 text-amber-500" /> Google Review Requests
          </div>
          <p className="text-xs text-muted-foreground">
            Sends a 1-tap Google Maps review link 2 hours after completed check-in.
          </p>
        </div>
      </div>
    </div>
  );
}
