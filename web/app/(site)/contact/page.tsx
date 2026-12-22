import { Submit } from "@/components/client";
import { Field, Notice } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { contactAction } from "../actions";

export const metadata = { title: "Contact" };

export default async function Contact({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  return (
    <main className="mx-auto grid max-w-5xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2">
      <div>
        <h1 className="text-4xl font-extrabold tracking-tight text-zinc-950 dark:text-white">Talk to us</h1>
        <p className="bk-muted mt-4">Tell us about your venue and we will help you choose a package and get set up.</p>
        <dl className="mt-8 space-y-4 text-sm">
          <div><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Email</dt><dd><a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a></dd></div>
          <div><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Call or WhatsApp</dt><dd><a className="bk-link" href="tel:+60125109716">012-510 9716</a> · <a className="bk-link" href="tel:+60176604771">017-660 4771</a></dd></div>
          <div><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Support hours</dt><dd className="text-zinc-800 dark:text-zinc-200">WhatsApp support, 9am to 9pm, Malaysia time</dd></div>
          <div><dt className="bk-muted text-xs font-semibold uppercase tracking-wide">Company</dt><dd className="text-zinc-800 dark:text-zinc-200">Zylax Technologies, Kuala Lumpur</dd></div>
        </dl>
      </div>
      <form action={contactAction} className="bk-card space-y-4">
        <Notice ok={p.ok} err={p.err} />
        <Field label="Your name"><input className="bk-input" name="name" required minLength={2} maxLength={80} /></Field>
        <Field label="Business name"><input className="bk-input" name="business" maxLength={120} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email"><input className="bk-input" name="email" type="email" /></Field>
          <Field label="Mobile number"><input className="bk-input" name="phone" type="tel" /></Field>
        </div>
        <Field label="How can we help?"><textarea className="bk-input" name="message" rows={4} maxLength={2000} /></Field>
        <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <Submit>Send message</Submit>
      </form>
    </main>
  );
}
