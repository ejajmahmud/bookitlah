import { Submit } from "@/components/client";
import { Field, Logo, Notice } from "@/components/ui";
import { q1 } from "@/lib/db";
import { back, int, type Search, sp, str } from "@/lib/form";
import { CATEGORIES, type Category, createBusiness } from "@/lib/onboarding";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { audit, requireUser } from "@/lib/session";
import { rm } from "@/lib/util";
import { q } from "@/lib/db";
import { redirect } from "next/navigation";

export const metadata = { title: "Set up your venue" };

async function createAction(fd: FormData) {
  "use server";
  const user = await requireUser("/onboarding");
  if (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id])) redirect("/portal");
  const name = str(fd, "name", 80);
  const category = str(fd, "category") as Category;
  if (name.length < 2) back("/onboarding", { err: "Enter your business name." });
  if (!(category in CATEGORIES)) back("/onboarding", { err: "Choose what kind of venue you run." });
  const plan = str(fd, "plan");
  const { business, outlet } = await createBusiness(user, { name, category, area: str(fd, "area", 60), address: str(fd, "address", 200), phone: str(fd, "phone", 30), units: int(fd, "units", 2), plan });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  await audit({ user, business }, "business.created", `${name} on ${plan} trial`);
  redirect("/portal?ok=" + encodeURIComponent(`Welcome. Your ${TRIAL_DAYS}-day free trial has started. Check your services and prices, then share your booking link.`));
}

export default async function Onboarding({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await requireUser("/onboarding");
  if (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id])) redirect("/portal");
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Logo />
      <h1 className="bk-h1 mt-8">Set up your venue</h1>
      <p className="bk-muted mt-1 text-sm">This takes about a minute. You can change everything later. No payment is needed for the {TRIAL_DAYS}-day trial.</p>
      <div className="mt-6"><Notice err={p.err} /></div>
      <form action={createAction} className="bk-card space-y-5">
        <Field label="Business name"><input className="bk-input" name="name" required minLength={2} maxLength={80} placeholder="Arena Futsal Cheras" /></Field>
        <fieldset>
          <legend className="bk-label">What do you run?</legend>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(CATEGORIES).map(([id, c], i) => (
              <label key={id} className="cursor-pointer">
                <input type="radio" name="category" value={id} defaultChecked={i === 0} className="peer sr-only" />
                <span className="block rounded-xl border border-zinc-300 px-4 py-3 text-sm font-semibold peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:border-zinc-700 dark:peer-checked:bg-blue-950">{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area" hint="For example Cheras, Bangsar, Subang Jaya."><input className="bk-input" name="area" maxLength={60} /></Field>
          <Field label="How many courts, chairs or stations?"><input className="bk-input" name="units" type="number" min={1} max={20} defaultValue={2} /></Field>
        </div>
        <Field label="Address"><input className="bk-input" name="address" maxLength={200} /></Field>
        <Field label="Counter phone number"><input className="bk-input" name="phone" type="tel" maxLength={30} /></Field>
        <fieldset>
          <legend className="bk-label">Package to try</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["starter", "pro", "multi"] as const).map((id) => (
              <label key={id} className="cursor-pointer">
                <input type="radio" name="plan" value={id} defaultChecked={id === "pro"} className="peer sr-only" />
                <span className="block h-full rounded-xl border border-zinc-300 px-4 py-3 text-sm peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:border-zinc-700 dark:peer-checked:bg-blue-950">
                  <span className="block font-bold">{PLANS[id].name}</span>
                  <span className="bk-muted text-xs">{id === "multi" ? "From " : ""}{rm(PLANS[id].monthlyCents).replace(".00", "")} a month</span>
                </span>
              </label>
            ))}
          </div>
          <p className="bk-muted mt-2 text-xs">You are not charged during the trial and can switch package anytime.</p>
        </fieldset>
        <Submit className="bk-btn w-full !py-3">Create my venue</Submit>
      </form>
    </main>
  );
}
