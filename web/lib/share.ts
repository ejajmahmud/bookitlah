/**
 * Pure helpers for the "Share and embed" toolkit: captions, the WhatsApp share link,
 * the copyable embed snippets and the opening hours summary printed on posters.
 * Nothing here touches the database, so it is safe to import anywhere.
 */

export const DEFAULT_ACCENT = "2563eb";
export type EmbedTheme = "light" | "dark";
export type CaptionLang = "en" | "ms" | "zh";

/** Six hex digits, nothing else. Anything other than that falls back to the default blue. */
export function safeAccent(v: unknown): string {
  return typeof v === "string" && /^[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : DEFAULT_ACCENT;
}

export function safeTheme(v: unknown): EmbedTheme {
  return v === "dark" ? "dark" : "light";
}

/** Black or white, whichever reads better on top of the accent colour. */
export function textOn(accent: string): "#ffffff" | "#111827" {
  const a = safeAccent(accent);
  const lin = [0, 2, 4].map((i) => {
    const c = parseInt(a.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  // Contrast against white is (1.05 / (lum + 0.05)); against near black it grows with lum.
  return lum > 0.4 ? "#111827" : "#ffffff";
}

/** Escape text for use inside a double or single quoted HTML attribute, or as HTML text. */
export function escAttr(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/`/g, "&#96;");
}

function base(appBase: string) {
  return String(appBase ?? "").replace(/\/+$/, "");
}

export function bookingUrl(appBase: string, slug: string) {
  return `${base(appBase)}/v/${encodeURIComponent(slug)}`;
}

export function embedUrl(appBase: string, slug: string, opts: { theme?: unknown; accent?: unknown } = {}) {
  const q = new URLSearchParams();
  const theme = safeTheme(opts.theme);
  const accent = safeAccent(opts.accent);
  if (theme !== "light") q.set("theme", theme);
  if (accent !== DEFAULT_ACCENT) q.set("accent", accent);
  const qs = q.toString();
  return `${base(appBase)}/embed/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`;
}

/** The link without its scheme, for printing under a QR code. */
export function shortLink(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "");
}

// ---------- captions ----------

/** One line of plain text, so a venue name cannot break a caption across lines. */
function oneLine(s: string) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

export function caption(lang: CaptionLang, venueName: string, url: string) {
  const name = oneLine(venueName);
  if (lang === "ms") return `Tempah ${name} secara online. Pilih masa anda dan sahkan dalam masa seminit: ${url}`;
  if (lang === "zh") return `在线预订 ${name}。选好时间，一分钟内完成预约：${url}`;
  return `Book ${name} online. Pick your time and confirm in a minute: ${url}`;
}

export function captions(venueName: string, url: string): { lang: CaptionLang; label: string; text: string }[] {
  return [
    { lang: "en", label: "English", text: caption("en", venueName, url) },
    { lang: "ms", label: "Bahasa Melayu", text: caption("ms", venueName, url) },
    { lang: "zh", label: "中文", text: caption("zh", venueName, url) },
  ];
}

/** A WhatsApp link that opens the share sheet with the message already typed. */
export function whatsappShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// ---------- embed snippets ----------

export function iframeSnippet(o: { appBase: string; slug: string; venueName: string; theme?: unknown; accent?: unknown; height?: number }) {
  const h = Number.isFinite(o.height) ? Math.min(1200, Math.max(320, Math.round(o.height as number))) : 560;
  const src = embedUrl(o.appBase, o.slug, { theme: o.theme, accent: o.accent });
  const title = `Book ${oneLine(o.venueName)} online`;
  return `<iframe src="${escAttr(src)}" title="${escAttr(title)}" width="100%" height="${h}" style="border:0;max-width:480px;width:100%" loading="lazy"></iframe>`;
}

/** Inline styles of the plain "Book now" button, shared by the snippet and its preview. */
export function buttonStyle(accent?: unknown): Record<string, string> {
  const a = safeAccent(accent);
  return {
    display: "inline-block",
    padding: "12px 22px",
    "border-radius": "10px",
    background: `#${a}`,
    color: textOn(a),
    font: "600 16px/1.2 system-ui,-apple-system,Segoe UI,sans-serif",
    "text-decoration": "none",
  };
}

export function buttonSnippet(o: { appBase: string; slug: string; venueName: string; accent?: unknown; label?: string }) {
  const style = Object.entries(buttonStyle(o.accent))
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  const label = oneLine(o.label ?? "") || "Book now";
  const title = `Book ${oneLine(o.venueName)} online`;
  return `<a href="${escAttr(bookingUrl(o.appBase, o.slug))}" target="_blank" rel="noopener" title="${escAttr(title)}" style="${escAttr(style)}">${escAttr(label)}</a>`;
}

// ---------- opening hours ----------

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function clock(min: number) {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/**
 * Opening hours grouped into runs of days that share the same times, Monday first.
 * For example [{ days: "Mon to Fri", hours: "10am to 10pm" }, { days: "Sat, Sun", hours: "Closed" }].
 */
export function hoursSummary(openHours: unknown): { days: string; hours: string }[] {
  const src = openHours && typeof openHours === "object" ? (openHours as Record<string, unknown>) : {};
  const order = [1, 2, 3, 4, 5, 6, 0];
  const text = order.map((d) => {
    const raw = Array.isArray(src[String(d)]) ? (src[String(d)] as unknown[]) : [];
    const ivs = raw
      .filter((iv): iv is [number, number] => Array.isArray(iv) && Number.isFinite(iv[0]) && Number.isFinite(iv[1]) && iv[1] > iv[0])
      .sort((a, b) => a[0] - b[0]);
    return ivs.length ? ivs.map(([a, b]) => `${clock(a)} to ${clock(b)}`).join(", ") : "Closed";
  });
  if (text.every((t) => t === text[0]) && text[0] !== "Closed") return [{ days: "Every day", hours: text[0] }];
  const out: { days: string; hours: string }[] = [];
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && text[j + 1] === text[i]) j++;
    const first = DAY[order[i]];
    const last = DAY[order[j]];
    out.push({ days: j === i ? first : j === i + 1 ? `${first}, ${last}` : `${first} to ${last}`, hours: text[i] });
    i = j + 1;
  }
  return out;
}
