import { PrintButton } from "@/components/client";
import { type Search, sp } from "@/lib/form";
import { portalCtx } from "@/lib/session";
import { bookingUrl, hoursSummary, shortLink } from "@/lib/share";
import { appUrl } from "@/lib/util";
import Link from "next/link";
import QRCode from "qrcode";

export const metadata = { title: "Print a poster" };
export const dynamic = "force-dynamic";

const KINDS = {
  a4: { label: "A4 counter poster", w: 210, h: 297 },
  a5: { label: "A5 table tent", w: 148, h: 210 },
  stickers: { label: "Sticker sheet, 8 per A4", w: 210, h: 297 },
} as const;
type Kind = keyof typeof KINDS;

/**
 * The sheet covers the portal chrome on screen and is the only thing on paper.
 * Sizes are in mm and come from the fixed table above, never from the address bar.
 */
function css(kind: Kind) {
  const { w, h } = KINDS[kind];
  const small = kind === "a5";
  return `
@page{size:${w}mm ${h}mm;margin:0}
.pp{position:fixed;inset:0;z-index:100;overflow:auto;background:#e4e4e7;color:#18181b;font-family:var(--font-sans),system-ui,sans-serif}
.pp a{text-decoration:none}
.pp-bar{position:sticky;top:0;left:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#ffffff;border-bottom:1px solid #d4d4d8}
.pp-bar p{margin:0 auto 0 0;font-size:13px;font-weight:600;color:#3f3f46}
.pp-tab{padding:6px 12px;border:1px solid #d4d4d8;border-radius:8px;background:#ffffff;font-size:12px;font-weight:700;color:#27272a;white-space:nowrap}
.pp-tab[aria-current]{background:#18181b;border-color:#18181b;color:#ffffff}
.pp-bar button{background:#2563eb !important;border-color:#2563eb !important;color:#ffffff !important}
.pp-sheet{box-sizing:border-box;width:${w}mm;height:${h}mm;margin:16px auto;background:#ffffff;color:#111111;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,.18)}
.pp-sheet *{box-sizing:border-box}
.pp-poster{display:flex;flex-direction:column;align-items:center;justify-content:space-between;height:100%;padding:${small ? 12 : 18}mm;text-align:center}
.pp-name{margin:0;font-size:${small ? 22 : 34}pt;font-weight:800;line-height:1.1;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.pp-head{margin:${small ? 3 : 5}mm 0 0;font-size:${small ? 30 : 46}pt;font-weight:800;line-height:1;color:#2563eb;letter-spacing:-.01em}
.pp-sub{margin:${small ? 2 : 3}mm 0 0;font-size:${small ? 11 : 15}pt;font-weight:600;color:#3f3f46}
.pp-qr{width:${small ? 72 : 110}mm;height:${small ? 72 : 110}mm;padding:${small ? 3 : 4}mm;border:${small ? 1 : 1.5}mm solid #111111;border-radius:${small ? 4 : 6}mm}
.pp-qr svg,.pp-sqr svg{display:block;width:100%;height:100%}
.pp-link{margin:0;font-size:${small ? 12 : 17}pt;font-weight:800;overflow-wrap:anywhere}
.pp-hours{margin:0;padding:0;list-style:none;font-size:${small ? 9 : 12}pt;color:#27272a;max-height:${small ? 22 : 34}mm;overflow:hidden}
.pp-hours b{font-weight:800}
.pp-by{margin:0;font-size:${small ? 7 : 9}pt;color:#71717a}
.pp-grid{display:grid;grid-template-columns:repeat(2,1fr);grid-template-rows:repeat(4,1fr);height:100%;padding:6mm}
.pp-st{display:flex;align-items:center;gap:4mm;min-width:0;padding:4mm;border:.2mm dashed #a1a1aa;overflow:hidden}
.pp-sqr{flex:0 0 auto;width:44mm;height:44mm}
.pp-stx{min-width:0;text-align:left}
.pp-stx b{display:block;font-size:15pt;font-weight:800;line-height:1.05;color:#2563eb}
.pp-stx span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:1.5mm;font-size:9.5pt;font-weight:800;line-height:1.15;overflow-wrap:anywhere}
.pp-stx small{display:block;margin-top:1.5mm;font-size:6.5pt;color:#3f3f46;overflow-wrap:anywhere}
.pp-stx i{display:block;margin-top:1.5mm;font-size:5.5pt;font-style:normal;color:#71717a}
@media print{
  html,body{width:${w}mm;height:${h}mm;margin:0 !important;padding:0 !important;overflow:hidden !important;background:#ffffff !important}
  .pp{position:fixed;inset:0;width:${w}mm;height:${h}mm;overflow:hidden;background:#ffffff}
  .pp-sheet{margin:0;box-shadow:none;page-break-after:avoid;break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;
}

export default async function SharePrintPage({ searchParams }: { searchParams: Search }) {
  const ctx = await portalCtx();
  const p = await sp(searchParams);
  const kind: Kind = p.kind === "a5" || p.kind === "stickers" ? p.kind : "a4";
  const o = ctx.outlet;
  const url = bookingUrl(appUrl(), o.slug);
  const link = shortLink(url);
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, width: 512, errorCorrectionLevel: "M" });
  const hours = hoursSummary(o.open_hours).slice(0, 4);

  return (
    <div className="pp">
      <style dangerouslySetInnerHTML={{ __html: css(kind) }} />
      <div className="pp-bar no-print">
        <p>{KINDS[kind].label}. Print at 100% scale with margins set to none.</p>
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <Link key={k} href={`/portal/share/print?kind=${k}`} className="pp-tab" aria-current={k === kind ? "page" : undefined}>
            {k === "stickers" ? "Stickers" : k.toUpperCase()}
          </Link>
        ))}
        <Link href="/portal/share" className="pp-tab">Back</Link>
        <PrintButton label="Print" />
      </div>

      <div className="pp-sheet">
        {kind === "stickers" ? (
          <div className="pp-grid">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="pp-st">
                <div className="pp-sqr" dangerouslySetInnerHTML={{ __html: qr }} />
                <div className="pp-stx">
                  <b>Scan to book</b>
                  <span>{o.name}</span>
                  <small>{link}</small>
                  <i>Powered by BookItLah</i>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="pp-poster">
            <div>
              <h1 className="pp-name">{o.name}</h1>
              <p className="pp-head">Book online</p>
              <p className="pp-sub">Scan with your phone camera. Pick a time and confirm in a minute.</p>
            </div>
            <div className="pp-qr" role="img" aria-label={`QR code for ${link}`} dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="pp-link">{link}</p>
            <ul className="pp-hours">
              {hours.map((h) => (
                <li key={h.days}>
                  <b>{h.days}</b> {h.hours}
                </li>
              ))}
            </ul>
            <p className="pp-by">Powered by BookItLah</p>
          </div>
        )}
      </div>
    </div>
  );
}
