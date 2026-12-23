import { availability } from "@/lib/booking";
import { type Search, sp } from "@/lib/form";
import { getVenue } from "@/lib/public";
import { DEFAULT_ACCENT, safeAccent, safeTheme, textOn } from "@/lib/share";
import { addDays, fmtDate, fmtTime, isDate, myNow, rm, weekdayOf } from "@/lib/util";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Book online", robots: { index: false, follow: false } };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * The whole widget is styled from this one sheet. The only values that vary are the theme,
 * picked from two fixed palettes, and the accent, which is six validated hex digits.
 */
function css(theme: "light" | "dark", accent: string) {
  const c =
    theme === "dark"
      ? { bg: "#0f1115", card: "#181b21", text: "#f4f4f5", muted: "#a1a1aa", line: "#2e323a" }
      : { bg: "#ffffff", card: "#f6f7f9", text: "#18181b", muted: "#5f6470", line: "#dfe2e7" };
  return `
.bkw{--a:#${accent};--on:${textOn(accent)};position:fixed;inset:0;overflow:auto;box-sizing:border-box;padding:16px;background:${c.bg};color:${c.text};font-size:14px;line-height:1.4}
.bkw *{box-sizing:border-box}
.bkw a{text-decoration:none;color:inherit}
.bkw-in{max-width:480px;margin:0 auto}
.bkw-eyebrow{margin:0;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
.bkw-name{margin:2px 0 0;font-size:20px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
.bkw-label{margin:16px 0 6px;font-size:12px;font-weight:700;color:${c.muted}}
.bkw-row{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}
.bkw-chip{flex:0 0 auto;max-width:100%;padding:8px 12px;border:1px solid ${c.line};border-radius:10px;background:${c.card};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bkw-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.bkw-day{display:flex;flex-direction:column;align-items:center;padding:7px 0;border:1px solid ${c.line};border-radius:10px;background:${c.card};font-size:11px;font-weight:600;color:${c.muted}}
.bkw-day b{font-size:15px;font-weight:800;color:${c.text}}
.bkw-chip:hover,.bkw-day:hover,.bkw-time:hover{border-color:var(--a)}
.bkw .bkw-on,.bkw .bkw-on b{background:var(--a);border-color:var(--a);color:var(--on)}
.bkw-times{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px}
.bkw-time{display:flex;flex-direction:column;align-items:center;padding:9px 4px;border:1px solid ${c.line};border-radius:10px;background:${c.card};font-weight:700}
.bkw-time small{font-size:11px;font-weight:600;color:${c.muted}}
.bkw-note{margin:0;padding:14px;border:1px dashed ${c.line};border-radius:10px;color:${c.muted};text-align:center}
.bkw-cta{display:block;margin-top:14px;padding:11px 14px;border-radius:10px;background:var(--a);color:var(--on) !important;font-weight:700;text-align:center}
.bkw-foot{margin:14px 0 0;font-size:11px;color:${c.muted};text-align:center}
.bkw-foot a{font-weight:700;color:${c.text}}
.bkw a:focus-visible{outline:2px solid var(--a);outline-offset:2px}
`;
}

export default async function EmbedPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { slug } = await params;
  const p = await sp(searchParams);
  const theme = safeTheme(p.theme);
  const accent = safeAccent(p.accent);
  const venue = await getVenue(slug);

  const frame = (body: React.ReactNode) => (
    <div className="bkw">
      <style dangerouslySetInnerHTML={{ __html: css(theme, accent) }} />
      <div className="bkw-in">
        {body}
        <p className="bkw-foot">
          Powered by <a href="/" target="_blank" rel="noopener">BookItLah</a>
        </p>
      </div>
    </div>
  );

  if (!venue || venue.services.length === 0) {
    return frame(<p className="bkw-note">Online booking is not available right now.</p>);
  }

  const { outlet, business, services } = venue;
  const today = myNow().date;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const service = services.find((s: any) => s.id === p.service) ?? services[0];
  const date = isDate(p.date) && days.includes(p.date) ? p.date : today;
  const slots = await availability(outlet, service, date, business);

  // Links inside the widget keep the look the venue chose. Every value is validated above.
  const self = (over: { service?: string; date?: string }) => {
    const q = new URLSearchParams({ service: over.service ?? service.id, date: over.date ?? date });
    if (theme !== "light") q.set("theme", theme);
    if (accent !== DEFAULT_ACCENT) q.set("accent", accent);
    return `/embed/${encodeURIComponent(outlet.slug)}?${q}`;
  };
  const full = `/v/${encodeURIComponent(outlet.slug)}?${new URLSearchParams({ service: service.id, date })}#book`;

  return frame(
    <>
      <p className="bkw-eyebrow">Book online</p>
      <h1 className="bkw-name">{outlet.name}</h1>

      {services.length > 1 ? (
        <>
          <p className="bkw-label" id="bkw-s">Service</p>
          <nav className="bkw-row" aria-labelledby="bkw-s">
            {services.map((s: any) => (
              <a key={s.id} href={self({ service: s.id })} className={`bkw-chip${s.id === service.id ? " bkw-on" : ""}`} aria-current={s.id === service.id ? "true" : undefined}>
                {s.name}
              </a>
            ))}
          </nav>
        </>
      ) : (
        <p className="bkw-label">{service.name}, {service.duration_min} min</p>
      )}

      <p className="bkw-label" id="bkw-d">Date</p>
      <nav className="bkw-days" aria-labelledby="bkw-d">
        {days.map((d) => (
          <a key={d} href={self({ date: d })} className={`bkw-day${d === date ? " bkw-on" : ""}`} aria-current={d === date ? "date" : undefined} aria-label={fmtDate(d)}>
            <span>{DAYS[weekdayOf(d)]}</span>
            <b>{Number(d.slice(8))}</b>
          </a>
        ))}
      </nav>

      <p className="bkw-label">Free times on {fmtDate(date)}</p>
      {slots.length ? (
        <div className="bkw-times">
          {slots.map((s) => (
            <a key={s.start} href={full} target="_blank" rel="noopener" className="bkw-time" aria-label={`Book ${fmtTime(s.start)}, ${rm(s.cents)}. Opens the booking page in a new tab.`}>
              {fmtTime(s.start)}
              <small>{rm(s.cents)}</small>
            </a>
          ))}
        </div>
      ) : (
        <p className="bkw-note">No free times on this day. Try another date.</p>
      )}

      <a href={full} target="_blank" rel="noopener" className="bkw-cta">
        Open the full booking page
      </a>
    </>
  );
}
