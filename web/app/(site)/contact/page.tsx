import { Submit } from "@/components/client";
import { Field, Notice } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { contactAction } from "../actions";

export const metadata = { title: "Contact" };

export default async function Contact({ searchParams }: { searchParams: Search }) {
  const p = await sp(searchParams);
  return (
    <main className="mx-auto grid w-full max-w-6xl items-start gap-x-16 gap-y-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.1fr]">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">Contact</p>
        <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-zinc-950 sm:text-5xl dark:text-white">Talk to us</h1>
        <p className="mt-5 max-w-md text-pretty text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">Tell us about your venue and we will help you choose a package and get set up.</p>
        <dl className="mt-10 max-w-md divide-y divide-zinc-200 border-y border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 py-4"><dt className="bk-muted text-xs font-semibold uppercase leading-5 tracking-wide">Email</dt><dd><a className="bk-link" href="mailto:hello@bookitlah.my">hello@bookitlah.my</a></dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 py-4"><dt className="bk-muted text-xs font-semibold uppercase leading-5 tracking-wide">Call or WhatsApp</dt><dd className="flex flex-col gap-1"><a className="bk-link" href="https://wa.me/60125109716" target="_blank" rel="noopener noreferrer">012-510 9716</a><a className="bk-link" href="https://wa.me/60176604771" target="_blank" rel="noopener noreferrer">017-660 4771</a></dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 py-4"><dt className="bk-muted text-xs font-semibold uppercase leading-5 tracking-wide">Support hours</dt><dd className="text-zinc-800 dark:text-zinc-200">WhatsApp support, 9am to 9pm, Malaysia time</dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 py-4"><dt className="bk-muted text-xs font-semibold uppercase leading-5 tracking-wide">Company</dt><dd className="text-zinc-800 dark:text-zinc-200">Zylax Technologies, Kuala Lumpur</dd></div>
        </dl>
      </div>
      <form action={contactAction} className="bk-card space-y-4 !p-6 sm:!p-8">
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
