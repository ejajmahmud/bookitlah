import { CopyButton } from "@/components/client";
import { Card, PageHeader } from "@/components/ui";
import { type Search, sp } from "@/lib/form";
import { getVenue } from "@/lib/public";
import { portalCtx } from "@/lib/session";
import { bookingUrl, buttonSnippet, buttonStyle, captions, DEFAULT_ACCENT, embedUrl, iframeSnippet, safeAccent, safeTheme, shortLink, whatsappShareUrl } from "@/lib/share";
import { appUrl } from "@/lib/util";
import Link from "next/link";
import QRCode from "qrcode";

export const metadata = { title: "Share and embed" };
export const dynamic = "force-dynamic";

const PLACES = [
  {
    name: "Instagram bio",
    how: "Open your profile, tap Edit profile, then Links, and add the booking link as an external link.",
  },
  {
    name: "Google Business Profile",
    how: "Open your Business Profile, choose Bookings or Edit profile, and paste the link as your booking or appointment link.",
  },
  {
    name: "WhatsApp Business quick reply",
    how: "Go to Business tools, then Quick replies, and save a reply such as /book that contains a caption from this page.",
  },
  {
    name: "WhatsApp Business catalogue",
    how: "Go to Business tools, then Catalogue, and paste the booking link into the link field of each item you offer.",
  },
  {
    name: "Facebook page button",
    how: "On your Page, choose Add action button or Edit action button, pick Book now, and paste the booking link.",
  },
];

const POSTERS = [
  { kind: "a4", name: "A4 counter poster", note: "For the counter, the door or the notice board." },
  { kind: "a5", name: "A5 table tent", note: "For tables, waiting areas and the cashier." },
  { kind: "stickers", name: "Sticker sheet", note: "8 small stickers on one A4 label sheet." },
];

function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="bk-label !mb-0">{label}</span>
        <CopyButton text={code} label="Copy code" />
      </div>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default async function SharePage({ searchParams }: { searchParams: Search }) {
  const ctx = await portalCtx();
  const p = await sp(searchParams);
  const o = ctx.outlet;
  const base = appUrl();
  const url = bookingUrl(base, o.slug);

  // The look of the embed, chosen with the small form below. Both values are validated before use.
  const theme = safeTheme(p.theme);
  const accent = safeAccent((p.accent ?? "").trim().replace(/^#/, ""));
  const badAccent = Boolean((p.accent ?? "").trim()) && accent === DEFAULT_ACCENT && (p.accent ?? "").trim().replace(/^#/, "").toLowerCase() !== DEFAULT_ACCENT;

  // The same check the public booking page uses, so this page never says the link works when it does not.
  const live = Boolean(await getVenue(o.slug));
  const needsGateway = ctx.business.plan === "launch" && !o.gateway_active;

  const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 220 });
  const qrDownload = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await QRCode.toString(url, { type: "svg", margin: 2, width: 1024 }))}`;
  const counterUrl = `${url}${url.includes("?") ? "&" : "?"}src=counter`;
  const counterQr = await QRCode.toString(counterUrl, { type: "svg", margin: 1, width: 220 });
  const counterQrDownload = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await QRCode.toString(counterUrl, { type: "svg", margin: 2, width: 1024 }))}`;
  const texts = captions(o.name, url);
  const frameCode = iframeSnippet({ appBase: base, slug: o.slug, venueName: o.name, theme, accent });
  const buttonCode = buttonSnippet({ appBase: base, slug: o.slug, venueName: o.name, accent });
  const bs = buttonStyle(accent);

  return (
    <>
      <PageHeader title="Share and embed" sub={`Put the booking link for ${o.name} where your customers already look.`}>
        <a href={url} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost">Open booking page</a>
      </PageHeader>

      {!live ? (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <div className="min-w-0">
            <p className="font-bold">Your booking page is not live yet.</p>
            <p className="mt-0.5">
              {!o.published
                ? "This outlet is not published, so customers who open the link will not find it."
                : needsGateway
                  ? "Online payment is not connected yet. On your plan the booking page goes live once HitPay is connected."
                  : "Customers who open the link will not find the page until the account is active again."}
              {" "}You can prepare everything here now and share it once the page is live.
            </p>
          </div>
          <Link href="/portal/settings" className="bk-btn shrink-0">Go to settings</Link>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 gap-5">
          <Card title="Your booking link" sub="One link for everything: your services, free times, prices and payment.">
            <div className="flex flex-wrap items-center gap-2">
              <input className="bk-input min-w-0 flex-1 basis-56 font-semibold" readOnly value={url} aria-label="Booking link" />
              <CopyButton text={url} label="Copy link" />
            </div>
            <h3 className="mt-5 text-sm font-bold text-zinc-950 dark:text-white">Where to put it</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {PLACES.map((pl) => (
                <li key={pl.name} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                  <p className="text-sm font-bold text-zinc-950 dark:text-white">{pl.name}</p>
                  <p className="bk-muted mt-1 text-xs leading-relaxed">{pl.how}</p>
                </li>
              ))}
            </ul>
            <p className="bk-muted mt-3 text-xs">Menu names in these apps change from time to time. Look for the setting with the closest name.</p>
          </Card>

          <Card
            title="Captions and WhatsApp"
            sub="Ready to paste into a post, a status, a broadcast or a quick reply."
            actions={<a href={whatsappShareUrl(texts[0].text)} target="_blank" rel="noopener noreferrer" className="bk-btn bk-btn-sm">Share on WhatsApp</a>}
          >
            <ul className="grid gap-3">
              {texts.map((t) => (
                <li key={t.lang} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{t.label}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <a href={whatsappShareUrl(t.text)} target="_blank" rel="noopener noreferrer" className="bk-btn-ghost bk-btn-sm">WhatsApp</a>
                      <CopyButton text={t.text} />
                    </span>
                  </div>
                  <p lang={t.lang} className="mt-2 break-words text-sm text-zinc-800 dark:text-zinc-200">{t.text}</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Add booking to your own website" sub="Paste one of these into your site. Customers always finish the booking on your BookItLah page, in a new tab.">
            <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="bk-label">Theme</span>
                <select name="theme" defaultValue={theme} className="bk-input !w-auto">
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label className="block">
                <span className="bk-label">Button colour (6 digit hex)</span>
                <input name="accent" defaultValue={accent} maxLength={7} pattern="#?[0-9a-fA-F]{6}" className="bk-input !w-32 font-mono" autoComplete="off" spellCheck={false} />
              </label>
              <span aria-hidden="true" className="mb-0.5 h-9 w-9 rounded-lg border border-zinc-300 dark:border-zinc-700" style={{ background: `#${accent}` }} />
              <button type="submit" className="bk-btn-ghost">Update code</button>
            </form>
            {badAccent ? <p role="alert" className="mb-4 text-xs font-semibold text-red-700 dark:text-red-400">That colour was not 6 hex digits such as 2563eb, so the default blue is used.</p> : null}

            <div className="grid gap-5 xl:grid-cols-2">
              <div className="grid min-w-0 content-start gap-3">
                <Snippet label="Availability widget (iframe)" code={frameCode} />
                <p className="bk-muted text-xs">Shows your services, the next 7 days and the free times. Works best in a space 320 to 480 pixels wide.</p>
                <Snippet label="Book now button (for sites that cannot use iframes)" code={buttonCode} />
                <div>
                  <span className="bk-label">Button preview</span>
                  <div className="rounded-lg border border-dashed border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-950">
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener"
                      title={`Book ${o.name} online`}
                      style={{ display: bs.display, padding: bs.padding, borderRadius: bs["border-radius"], background: bs.background, color: bs.color, font: bs.font, textDecoration: "none" }}
                    >
                      Book now
                    </a>
                  </div>
                </div>
              </div>
              <div className="min-w-0">
                <span className="bk-label">Widget preview</span>
                <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <iframe src={embedUrl("", o.slug, { theme, accent })} title={`Preview of the booking widget for ${o.name}`} loading="lazy" className="mx-auto block h-[560px] w-full max-w-[480px] border-0" />
                </div>
                {!live ? <p className="bk-muted mt-2 text-xs">The widget shows a short "not available" message until your booking page is live.</p> : null}
              </div>
            </div>
          </Card>
        </div>

        <div className="grid min-w-0 content-start gap-5">
          <Card title="QR code" sub="Customers scan it with their phone camera.">
            <div className="mx-auto w-fit rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700" role="img" aria-label={`QR code for ${shortLink(url)}`} dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="bk-muted mt-3 break-all text-center text-xs">{shortLink(url)}</p>
            <a href={qrDownload} download={`${o.slug}-booking-qr.svg`} className="bk-btn-ghost mt-3 w-full">Download SVG</a>
          </Card>

          <Card title="Counter QR for walk-ins" sub="Stand this at the counter. A walk-in scans it, picks a free time today and books on their own phone, so staff only check the ticket.">
            <div className="mx-auto w-fit rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700" role="img" aria-label="Counter QR code for walk-in bookings" dangerouslySetInnerHTML={{ __html: counterQr }} />
            <p className="bk-muted mt-3 text-xs">It books today only, and these bookings are labelled Counter QR in your reports.{o.gateway_active ? "" : " Online payment is not connected, so the customer still pays at the counter."}</p>
            <a href={counterQrDownload} download={`${o.slug}-counter-qr.svg`} className="bk-btn-ghost mt-3 w-full">Download SVG</a>
          </Card>

          <Card title="Printable posters" sub="Each opens ready to print, with your venue name, QR code and opening hours.">
            <ul className="grid gap-2">
              {POSTERS.map((po) => (
                <li key={po.kind} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-950 dark:text-white">{po.name}</p>
                    <p className="bk-muted mt-0.5 text-xs">{po.note}</p>
                  </div>
                  <Link href={`/portal/share/print?kind=${po.kind}`} target="_blank" className="bk-btn-ghost bk-btn-sm shrink-0">Open</Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
