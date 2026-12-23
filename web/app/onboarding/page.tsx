import { Submit } from "@/components/client";
import { Field, Logo, Notice } from "@/components/ui";
import { q, q1 } from "@/lib/db";
import { back, bool, int, type Search, sp, str } from "@/lib/form";
import { AGREEMENT_TERMS, enrolLaunch, GROUPS, groupOf, LaunchFull, launchState, sendAgreementCopy } from "@/lib/launch";
import { CATEGORIES, type Category, createBusiness } from "@/lib/onboarding";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { audit, clientIp, requireUser } from "@/lib/session";
import { rm } from "@/lib/util";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Set up your venue" };
export const dynamic = "force-dynamic";

async function createAction(fd: FormData) {
  "use server";
  const user = await requireUser("/onboarding");
  if (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id])) redirect("/portal");
  const launch = str(fd, "offer") === "launch";
  const here = launch ? "/onboarding?offer=launch" : "/onboarding";
  const name = str(fd, "name", 80);
  const category = str(fd, "category") as Category;
  const signer = str(fd, "signer", 80);
  if (name.length < 2) back(here, { err: "Enter your business name." });
  if (!(category in CATEGORIES)) back(here, { err: "Choose what kind of venue you run." });
  if (launch) {
    if (!user.verified) back(here, { err: "Confirm your email address first, using the link we emailed you. You can send it again from My account." });
    if (signer.length < 3) back(here, { err: "Type your full name to accept the agreement." });
    if (!bool(fd, "agree")) back(here, { err: "Tick the box to accept the Founding Venue Agreement." });
    const state = await launchState();
    if (!state.open || state.places[groupOf(category)].left <= 0) back(here, { err: `The open founding places for ${GROUPS[groupOf(category)].toLowerCase()} are taken. You can start a ${TRIAL_DAYS}-day trial instead, or contact us to join the waiting list.` });
  }
  const plan = launch ? "starter" : str(fd, "plan");
  const { business, outlet } = await createBusiness(user, { name, category, area: str(fd, "area", 60), address: str(fd, "address", 200), phone: str(fd, "phone", 30), units: int(fd, "units", 2), plan });
  await q("UPDATE outlets SET published = true WHERE id = $1", [outlet.id]);
  if (launch) {
    try {
      const b = await enrolLaunch({ businessId: business.id, category, signerName: signer, signerEmail: user.email, userId: user.id, ip: await clientIp() });
      await audit({ user, business }, "launch.joined", `${name}, agreement accepted by ${signer}`);
      await sendAgreementCopy(b).catch(() => {});
      redirect("/portal/settings?ok=" + encodeURIComponent("Welcome, founding venue. Connect your HitPay account below to open your booking page."));
    } catch (e) {
      if (!(e instanceof LaunchFull)) throw e;
      await audit({ user, business }, "business.created", `${name}: launch places were taken, started a trial`);
      redirect("/portal?ok=" + encodeURIComponent(`The last founding place for your venue type was just taken, so your venue starts on a ${TRIAL_DAYS}-day free trial instead. Contact us to join the waiting list.`));
    }
  }
  await audit({ user, business }, "business.created", `${name} on ${plan} trial`);
  redirect("/portal?ok=" + encodeURIComponent(`Welcome. Your ${TRIAL_DAYS}-day free trial has started. Check your services and prices, then share your booking link.`));
}

export default async function Onboarding({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  const user = await requireUser("/onboarding");
  if (await q1("SELECT 1 FROM members WHERE user_id = $1 AND active", [user.id])) redirect("/portal");
  const state = await launchState();
  const launch = p.offer === "launch" && state.open && state.totalLeft > 0;
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Logo />
      <h1 className="bk-h1 mt-8">{launch ? "Claim your founding place" : "Set up your venue"}</h1>
      <p className="bk-muted mt-1 text-sm">{launch ? "The Pro package free for 12 months under a one-year agreement. You pay 5% only on bookings your customers pay for online." : `This takes about a minute. You can change everything later. No payment is needed for the ${TRIAL_DAYS}-day trial.`}</p>
      <div className="mt-6"><Notice err={p.err ?? (p.offer === "launch" && !launch ? "The open founding places are taken for now. You can start a free trial below, or contact us to join the waiting list." : undefined)} /></div>
      {!launch && state.open && state.totalLeft > 0 ? <p className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">Founding venue places are open: Pro free for 12 months, 5% on online bookings, one-year agreement. <Link className="bk-pill" href="/onboarding?offer=launch">Take that offer instead</Link>.</p> : null}
      <form action={createAction} className="bk-card space-y-5">
        <input type="hidden" name="offer" value={launch ? "launch" : ""} />
        <Field label="Business name"><input className="bk-input" name="name" required minLength={2} maxLength={80} placeholder="Arena Futsal Cheras" /></Field>
        <fieldset>
          <legend className="bk-label">What do you run?</legend>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(CATEGORIES).map(([id, c], i) => (
              <label key={id} className="cursor-pointer">
                <input type="radio" name="category" value={id} defaultChecked={i === 0} className="peer sr-only" />
                <span className="block rounded-xl border border-zinc-300 px-4 py-3 text-sm font-semibold peer-checked:border-blue-600 peer-checked:bg-blue-50 dark:border-zinc-700 dark:peer-checked:bg-blue-950">
                  {c.label}
                  {launch ? <span className="bk-muted block text-xs font-normal">{state.places[groupOf(id)].left} founding places open</span> : null}
                </span>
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
        {launch ? (
          <fieldset className="rounded-xl border border-zinc-300 p-4 dark:border-zinc-700">
            <legend className="px-1 text-sm font-bold text-zinc-950 dark:text-white">Founding Venue Agreement, 1 year</legend>
            <ol className="max-h-72 list-decimal space-y-2 overflow-y-auto pl-5 text-sm text-zinc-700 dark:text-zinc-300" tabIndex={0} aria-label="Agreement terms">
              {AGREEMENT_TERMS.map(([k, v]) => <li key={k}><strong className="text-zinc-950 dark:text-white">{k}.</strong> {v}</li>)}
            </ol>
            <p className="bk-muted mt-3 text-xs">Between Zylax Technologies, Kuala Lumpur, and your business. The BookItLah Terms of Service and Privacy Policy also apply. A copy is emailed to {user.email}.</p>
            <Field label="Your full name, as your signature" className="mt-4"><input className="bk-input" name="signer" required minLength={3} maxLength={80} autoComplete="name" defaultValue={user.name} /></Field>
            <label className="mt-3 flex items-start gap-2 text-sm text-zinc-800 dark:text-zinc-200"><input type="checkbox" name="agree" required className="mt-1" /><span>I am authorised to accept this agreement for my business, and I accept it.</span></label>
          </fieldset>
        ) : (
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
        )}
        <Submit className="bk-btn w-full !py-3">{launch ? "Accept and create my venue" : "Create my venue"}</Submit>
      </form>
    </main>
  );
}
