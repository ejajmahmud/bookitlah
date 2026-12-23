// Hand-built product illustrations and infographics for the public pages.
// Server components only: inline SVG and plain markup, no client code, no external assets.
import { COMMISSION_CAP_CENTS, COMMISSION_PCT, LAUNCH_COMMISSION_PCT, LAUNCH_MONTHS, PLANS } from "@/lib/plans";
import type { ReactNode } from "react";

/* ---------- shared tokens ---------- */

const surface = "fill-white dark:fill-zinc-900";
const hair = "stroke-zinc-200 dark:stroke-zinc-700";
const frame = "stroke-zinc-300 dark:stroke-zinc-600";
const ink = "fill-zinc-900 dark:fill-zinc-100";
const mute = "fill-zinc-500 dark:fill-zinc-400";
const soft = "fill-zinc-100 dark:fill-zinc-800";
const brand = "fill-blue-600 dark:fill-blue-500";
const brandSoft = "fill-blue-50 dark:fill-blue-950";
const brandMid = "fill-blue-100 dark:fill-blue-900";
const brandInk = "fill-blue-700 dark:fill-blue-300";
const brandLine = "stroke-blue-600 dark:stroke-blue-400";

/** Shared type scale for the marketing pages, so every section lines up. */
export const eyebrowCls = "text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400";
export const h1Cls = "text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-zinc-950 sm:text-5xl lg:text-6xl dark:text-white";
export const h2Cls = "text-balance text-3xl font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-4xl dark:text-white";
export const h3Cls = "text-lg font-bold tracking-tight text-zinc-950 dark:text-white";
export const leadCls = "text-pretty text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400";
export const wrapCls = "mx-auto w-full max-w-6xl px-4 sm:px-6";
export const sectionCls = "py-16 sm:py-24";

export function SectionHead({ eyebrow, title, children, center = false }: { eyebrow?: string; title: ReactNode; children?: ReactNode; center?: boolean }) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      {eyebrow ? <p className={eyebrowCls}>{eyebrow}</p> : null}
      <h2 className={`${h2Cls} ${eyebrow ? "mt-3" : ""}`}>{title}</h2>
      {children ? <p className={`${leadCls} mt-4`}>{children}</p> : null}
    </div>
  );
}

export function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  );
}

export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

const money = (cents: number) => `RM${(cents / 100).toFixed(2)}`;
const whole = (cents: number) => `RM${Math.round(cents / 100).toLocaleString("en-MY")}`;

/* ---------- QR pattern ---------- */

function qrPath(seed: number, n = 21) {
  let s = seed;
  const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const finder = (r: number, c: number): boolean | null => {
    for (const [or, oc] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const i = r - or;
      const j = c - oc;
      if (i >= -1 && i <= 7 && j >= -1 && j <= 7) {
        if (i < 0 || i > 6 || j < 0 || j > 6) return false;
        return i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4);
      }
    }
    return null;
  };
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const f = finder(r, c);
      const on = f === null ? rnd() > 0.52 : f;
      if (on) d += `M${c} ${r}h1v1h-1z`;
    }
  }
  return d;
}

function Qr({ x, y, size, seed = 7 }: { x: number; y: number; size: number; seed?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 21})`}>
      <path d={qrPath(seed)} className={ink} shapeRendering="crispEdges" />
    </g>
  );
}

/* ---------- phone screens ---------- */

type Screen = "find" | "slot" | "ticket";
const SCREEN_LABEL: Record<Screen, string> = {
  find: "Phone screen showing a search for venues with open slots",
  slot: "Phone screen showing a grid of times with one slot selected",
  ticket: "Phone screen showing a confirmed booking with a QR ticket",
};

function FindScreen() {
  const card = (y: number, name: string, slots: string, primary: boolean) => (
    <g>
      <rect x="12" y={y} width="136" height="92" rx="10" className={`${surface} ${hair}`} />
      <rect x="17" y={y + 5} width="126" height="42" rx="7" className={primary ? brandSoft : soft} />
      {primary ? (
        <g className={brandLine} fill="none" strokeWidth="1.2">
          <rect x="50" y={y + 12} width="60" height="28" rx="2" />
          <path d={`M80 ${y + 12}v28`} />
          <circle cx="80" cy={y + 26} r="6" />
        </g>
      ) : (
        <g className="stroke-zinc-400 dark:stroke-zinc-500" fill="none" strokeWidth="1.2" strokeLinecap="round">
          <path d={`M62 ${y + 36}h36M68 ${y + 36}v-10h24v10M72 ${y + 26}v-10h16v10`} />
        </g>
      )}
      <text x="19" y={y + 64} fontSize="9.5" className={`${ink} font-bold`}>{name}</text>
      <text x="19" y={y + 78} fontSize="7.5" className={mute}>Open today</text>
      <rect x="102" y={y + 62} width="40" height="16" rx="8" className={primary ? brand : soft} />
      <text x="122" y={y + 73} fontSize="7.5" textAnchor="middle" className={primary ? "fill-white font-bold" : `${ink} font-bold`}>{slots}</text>
    </g>
  );
  return (
    <g>
      <text x="14" y="42" fontSize="12" className={`${ink} font-bold`}>Explore</text>
      <rect x="12" y="52" width="136" height="24" rx="8" className={soft} />
      <g className="stroke-zinc-500 dark:stroke-zinc-400" fill="none" strokeWidth="1.4" strokeLinecap="round">
        <circle cx="24" cy="63.5" r="3.6" />
        <path d="M26.8 66.3l2.8 2.8" />
      </g>
      <text x="36" y="67" fontSize="8.5" className={mute}>Futsal near me</text>
      {card(86, "Futsal court", "6 slots", true)}
      {card(186, "Barbershop", "3 slots", false)}
    </g>
  );
}

function SlotScreen() {
  const days = [["Thu", "13"], ["Fri", "14"], ["Sat", "15"], ["Sun", "16"]];
  const times = ["4:00", "5:00", "6:00", "7:00", "8:00", "9:00", "10:00", "11:00", "12:00"];
  const state = ["free", "taken", "taken", "free", "pick", "taken", "free", "free", "taken"];
  return (
    <g>
      <text x="14" y="42" fontSize="12" className={`${ink} font-bold`}>Pick a time</text>
      {days.map(([d, n], i) => {
        const x = 12 + i * 35.3;
        const on = i === 1;
        return (
          <g key={d}>
            <rect x={x} y="52" width="30" height="34" rx="8" className={on ? brand : `${surface} ${hair}`} />
            <text x={x + 15} y="65" fontSize="7" textAnchor="middle" className={on ? "fill-blue-100" : mute}>{d}</text>
            <text x={x + 15} y="79" fontSize="10.5" textAnchor="middle" className={on ? "fill-white font-bold" : `${ink} font-bold`}>{n}</text>
          </g>
        );
      })}
      <text x="14" y="106" fontSize="7.5" className={`${mute} font-semibold`}>EVENING, PM</text>
      {times.map((t, i) => {
        const x = 12 + (i % 3) * 47;
        const y = 114 + Math.floor(i / 3) * 31;
        const st = state[i];
        return (
          <g key={t}>
            <rect x={x} y={y} width="42" height="25" rx="7" className={st === "pick" ? brand : st === "taken" ? soft : `${surface} ${hair}`} />
            <text x={x + 21} y={y + 16} fontSize="8.5" textAnchor="middle" className={st === "pick" ? "fill-white font-bold" : st === "taken" ? "fill-zinc-400 dark:fill-zinc-500" : `${ink} font-semibold`}>{t}</text>
            {st === "taken" ? <path d={`M${x + 11} ${y + 13}h20`} className="stroke-zinc-400 dark:stroke-zinc-500" strokeWidth="1" /> : null}
          </g>
        );
      })}
      <rect x="12" y="214" width="136" height="38" rx="9" className={brandSoft} />
      <text x="21" y="230" fontSize="8.5" className={`${brandInk} font-bold`}>Court 2, 1 hour</text>
      <text x="21" y="243" fontSize="7.5" className={brandInk}>Held for you while you pay</text>
      <rect x="12" y="260" width="136" height="28" rx="9" className={brand} />
      <text x="80" y="278" fontSize="9.5" textAnchor="middle" className="fill-white font-bold">Book 8:00 PM</text>
    </g>
  );
}

function TicketScreen() {
  return (
    <g>
      <text x="14" y="42" fontSize="12" className={`${ink} font-bold`}>Your ticket</text>
      <rect x="12" y="52" width="136" height="236" rx="12" className={`${surface} ${hair}`} />
      <rect x="50" y="62" width="60" height="16" rx="8" className={brandSoft} />
      <text x="80" y="73" fontSize="7.5" textAnchor="middle" className={`${brandInk} font-bold`}>Confirmed</text>
      <Qr x={36} y={88} size={88} seed={11} />
      <path d="M12 190h136" className={hair} strokeDasharray="3 3" />
      <text x="80" y="210" fontSize="10" textAnchor="middle" className={`${ink} font-bold`}>Court 2, Futsal</text>
      <text x="80" y="225" fontSize="8.5" textAnchor="middle" className={mute}>Fri 14, 8:00 PM</text>
      <rect x="40" y="238" width="80" height="18" rx="5" className={soft} />
      <text x="80" y="250.5" fontSize="8.5" textAnchor="middle" className={`${ink} font-semibold`} style={{ letterSpacing: "0.08em" }}>BK-20418</text>
      <text x="80" y="275" fontSize="7.5" textAnchor="middle" className={mute}>Show this at the counter</text>
    </g>
  );
}

/** One phone-shaped frame with a product screen inside. `label` set: announced as an image. Otherwise decorative. */
export function PhoneScreen({ screen, className = "", decorative = false }: { screen: Screen; className?: string; decorative?: boolean }) {
  return (
    <svg viewBox="0 0 160 320" className={`block h-auto w-full ${className}`} {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": SCREEN_LABEL[screen] })}>
      <rect x="1" y="1" width="158" height="318" rx="24" className={`${surface} ${frame}`} strokeWidth="1.5" />
      <rect x="62" y="10" width="36" height="5" rx="2.5" className={soft} />
      {screen === "find" ? <FindScreen /> : screen === "slot" ? <SlotScreen /> : <TicketScreen />}
      <rect x="60" y="304" width="40" height="3.5" rx="1.75" className={soft} />
    </svg>
  );
}

/** Three steps for a customer: find a venue, pick a live slot, show the QR ticket. Captions are passed in so they can be translated. */
export function BookingFlowGraphic({ steps, className = "" }: { steps: [string, string, string]; className?: string }) {
  const screens: Screen[] = ["find", "slot", "ticket"];
  return (
    <div className={`relative ${className}`}>
      <div aria-hidden="true" className="pointer-events-none absolute bottom-10 left-12 top-10 border-l border-dashed border-zinc-300 sm:bottom-auto sm:left-[16.67%] sm:right-[16.67%] sm:top-36 sm:border-l-0 sm:border-t dark:border-zinc-700" />
      <ol className="relative grid gap-10 sm:grid-cols-3 sm:gap-6">
      {steps.map((text, i) => (
        <li key={i} className="relative flex items-center gap-6 sm:flex-col sm:gap-7">
          <div className="w-24 shrink-0 sm:w-36">
            <PhoneScreen screen={screens[i]} />
          </div>
          <div className="min-w-0 sm:max-w-[16rem] sm:text-center">
            <p className="text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">0{i + 1}</p>
            <p className="mt-1.5 text-pretty text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-100">{text}</p>
          </div>
        </li>
      ))}
      </ol>
    </div>
  );
}

/* ---------- calendar ---------- */

type Block = { c: number; r: number; span: number; kind: "online" | "counter" | "repeat" | "locked"; title: string; sub: string };
const BLOCKS: Block[] = [
  { c: 0, r: 0, span: 2, kind: "online", title: "Aiman R.", sub: "Paid online" },
  { c: 0, r: 3, span: 1, kind: "counter", title: "Walk-in", sub: "Paid at counter" },
  { c: 1, r: 1, span: 1, kind: "online", title: "Farah L.", sub: "Deposit paid" },
  { c: 1, r: 3, span: 1, kind: "locked", title: "Locked", sub: "Customer is paying" },
  { c: 2, r: 2, span: 2, kind: "repeat", title: "Weekly team", sub: "Repeats every Friday" },
  { c: 3, r: 0, span: 1, kind: "counter", title: "Walk-in", sub: "Paid at counter" },
  { c: 3, r: 4, span: 2, kind: "online", title: "Daniel T.", sub: "Paid online" },
];

/** The venue's day view: courts as columns, bookings as blocks, one slot locked while a customer pays. */
export function CalendarMock({ className = "" }: { className?: string }) {
  const X0 = 58;
  const CW = 123;
  const Y0 = 78;
  const RH = 44;
  const hours = ["5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM"];
  return (
    <svg viewBox="0 0 560 352" className={`block h-auto w-full ${className}`} role="img" aria-label="Calendar for one evening with four courts as columns. Bookings paid online, walk-ins and a weekly repeat booking sit side by side, and one 8 PM slot is locked while a customer pays.">
      <rect x="0.5" y="0.5" width="559" height="351" rx="16" className={`${surface} ${hair}`} />
      <text x="20" y="31" fontSize="14" className={`${ink} font-bold`}>Calendar</text>
      <rect x="92" y="16" width="52" height="20" rx="10" className={soft} />
      <text x="118" y="30" fontSize="10" textAnchor="middle" className={`${ink} font-semibold`}>Today</text>
      <g>
        <rect x="330" y="21" width="10" height="10" rx="3" className={brand} />
        <text x="345" y="30" fontSize="10" className={mute}>Online</text>
        <rect x="392" y="21" width="10" height="10" rx="3" className="fill-zinc-300 dark:fill-zinc-600" />
        <text x="407" y="30" fontSize="10" className={mute}>Counter</text>
        <rect x="462.5" y="21.5" width="9" height="9" rx="3" className={`${brandSoft} ${brandLine}`} strokeDasharray="2 2" />
        <text x="477" y="30" fontSize="10" className={mute}>Locked</text>
      </g>
      <path d="M0.5 48h559" className={hair} />
      {[0, 1, 2, 3].map((c) => (
        <g key={c}>
          <text x={X0 + c * CW + CW / 2} y="67" fontSize="11" textAnchor="middle" className={`${ink} font-semibold`}>Court {c + 1}</text>
          <path d={`M${X0 + c * CW} 48V344`} className={hair} />
        </g>
      ))}
      {hours.map((h, r) => (
        <g key={h}>
          <path d={`M0.5 ${Y0 + r * RH}h559`} className={hair} />
          <text x="48" y={Y0 + r * RH + 16} fontSize="10" textAnchor="end" className={mute}>{h}</text>
        </g>
      ))}
      {BLOCKS.map((b, i) => {
        const x = X0 + b.c * CW + 4;
        const y = Y0 + b.r * RH + 4;
        const w = CW - 8;
        const h = b.span * RH - 8;
        const fill = b.kind === "online" ? brand : b.kind === "counter" ? soft : b.kind === "repeat" ? brandMid : `${brandSoft} ${brandLine}`;
        const t1 = b.kind === "online" ? "fill-white" : b.kind === "counter" ? ink : brandInk;
        const t2 = b.kind === "online" ? "fill-blue-100" : b.kind === "counter" ? mute : brandInk;
        return (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} rx="8" className={fill} strokeDasharray={b.kind === "locked" ? "4 3" : undefined} strokeWidth={b.kind === "locked" ? 1.5 : undefined} />
            {b.kind === "counter" ? <rect x={x} y={y} width="3" height={h} rx="1.5" className="fill-zinc-400 dark:fill-zinc-500" /> : null}
            <text x={x + 10} y={y + 15} fontSize="10.5" className={`${t1} font-bold`}>{b.title}</text>
            <text x={x + 10} y={y + 28} fontSize="8.5" className={t2}>{b.sub}</text>
            {b.kind === "locked" ? (
              <g transform={`translate(${x + w - 20} ${y + 5})`} className={brandLine} fill="none" strokeWidth="1.4" strokeLinecap="round">
                <rect x="1" y="6" width="10" height="8" rx="2" className={`${brand} stroke-none`} />
                <path d="M3.2 6V4.2a2.8 2.8 0 015.6 0V6" />
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- counter POS ---------- */

/** A counter sale: line items, a total and the four payment methods the POS accepts. */
export function PosMock({ className = "" }: { className?: string }) {
  const items = [
    ["Court 2, 1 hour", "Futsal, 8:00 PM", "RM40.00"],
    ["Bib rental", "2 x RM3.00", "RM6.00"],
    ["Isotonic drink", "3 x RM3.00, 21 left in stock", "RM9.00"],
  ];
  const methods = ["Cash", "DuitNow QR", "Card terminal", "Bank transfer"];
  return (
    <svg viewBox="0 0 340 396" className={`block h-auto w-full ${className}`} role="img" aria-label="Counter sale with a court booking, a rental and a drink, a total of RM55.00, and payment by cash, DuitNow QR, card terminal or bank transfer.">
      <rect x="0.5" y="0.5" width="339" height="395" rx="16" className={`${surface} ${hair}`} />
      <text x="20" y="32" fontSize="14" className={`${ink} font-bold`}>Counter sale</text>
      <rect x="236" y="16" width="84" height="22" rx="11" className={soft} />
      <text x="278" y="31" fontSize="9.5" textAnchor="middle" className={`${ink} font-semibold`}>Staff: Counter</text>
      <path d="M0.5 52h339" className={hair} />
      {items.map(([n, s, p], i) => {
        const y = 52 + i * 46;
        return (
          <g key={n}>
            <text x="20" y={y + 22} fontSize="11.5" className={`${ink} font-semibold`}>{n}</text>
            <text x="20" y={y + 36} fontSize="9.5" className={mute}>{s}</text>
            <text x="320" y={y + 28} fontSize="11.5" textAnchor="end" className={`${ink} font-semibold`}>{p}</text>
            <path d={`M20 ${y + 46}h300`} className={hair} />
          </g>
        );
      })}
      <text x="20" y="222" fontSize="11" className={mute}>Total</text>
      <text x="320" y="228" fontSize="24" textAnchor="end" className={`${ink} font-extrabold`}>RM55.00</text>
      <text x="20" y="262" fontSize="9" className={`${mute} font-semibold`} style={{ letterSpacing: "0.08em" }}>PAYMENT</text>
      {methods.map((m, i) => {
        const x = 20 + (i % 2) * 154;
        const y = 272 + Math.floor(i / 2) * 36;
        const on = i === 1;
        return (
          <g key={m}>
            <rect x={x + 0.5} y={y + 0.5} width="145" height="28" rx="8" className={on ? `${brandSoft} ${brandLine}` : `${surface} ${hair}`} strokeWidth={on ? 1.5 : 1} />
            <text x={x + 73} y={y + 18.5} fontSize="10.5" textAnchor="middle" className={on ? `${brandInk} font-bold` : `${ink} font-semibold`}>{m}</text>
          </g>
        );
      })}
      <rect x="20" y="346" width="300" height="34" rx="9" className={brand} />
      <text x="170" y="367.5" fontSize="12" textAnchor="middle" className="fill-white font-bold">Charge RM55.00</text>
    </svg>
  );
}

/* ---------- ticket ---------- */

/** The customer's booking ticket with a QR code that staff scan at the counter. */
export function TicketMock({ className = "" }: { className?: string }) {
  const field = (x: number, y: number, k: string, v: string) => (
    <g>
      <text x={x} y={y} fontSize="8.5" className={`${mute} font-semibold`} style={{ letterSpacing: "0.08em" }}>{k}</text>
      <text x={x} y={y + 17} fontSize="12.5" className={`${ink} font-bold`}>{v}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 300 400" className={`block h-auto w-full ${className}`} role="img" aria-label="Booking ticket for Court 2 on Friday from 8 PM to 9 PM, with the deposit paid, a booking reference and a QR code to show at the counter.">
      <path d="M16 1H284A15 15 0 0 1 299 16V236A12 12 0 0 0 299 260V384A15 15 0 0 1 284 399H16A15 15 0 0 1 1 384V260A12 12 0 0 0 1 236V16A15 15 0 0 1 16 1Z" className={`${surface} ${frame}`} />
      <rect x="24" y="22" width="22" height="22" rx="6" className={brand} />
      <text x="35" y="38" fontSize="12" textAnchor="middle" className="fill-white font-extrabold">B</text>
      <text x="54" y="38" fontSize="12.5" className={`${ink} font-bold`}>BookItLah</text>
      <rect x="202" y="23" width="74" height="20" rx="10" className={brandSoft} />
      <text x="239" y="37" fontSize="9.5" textAnchor="middle" className={`${brandInk} font-bold`}>Confirmed</text>
      <text x="24" y="86" fontSize="19" className={`${ink} font-extrabold`}>Court 2, Futsal</text>
      <text x="24" y="105" fontSize="11" className={mute}>1 hour, booked online</text>
      {field(24, 136, "DAY", "Friday")}
      {field(150, 136, "TIME", "8:00 PM to 9:00 PM")}
      {field(24, 188, "DEPOSIT PAID", "RM20.00")}
      {field(150, 188, "AT THE COUNTER", "RM20.00")}
      <path d="M22 248h256" className={frame} strokeDasharray="4 4" />
      <Qr x={24} y={272} size={104} seed={23} />
      <text x="146" y="296" fontSize="12.5" className={`${ink} font-bold`}>Show this at</text>
      <text x="146" y="312" fontSize="12.5" className={`${ink} font-bold`}>the counter</text>
      <text x="146" y="332" fontSize="9.5" className={mute}>Staff scan it from any phone.</text>
      <rect x="146" y="350" width="92" height="24" rx="6" className={soft} />
      <text x="192" y="366" fontSize="11" textAnchor="middle" className={`${ink} font-semibold`} style={{ letterSpacing: "0.08em" }}>BK-20418</text>
    </svg>
  );
}

/* ---------- cash closing ---------- */

/** End of day: takings by payment method, already added up. Figures are sample data. */
export function ClosingMock({ className = "" }: { className?: string }) {
  const rows: [string, number][] = [["Cash", 420], ["DuitNow QR", 385], ["Card terminal", 160], ["Online deposits", 240]];
  const total = rows.reduce((s, r) => s + r[1], 0);
  return (
    <svg viewBox="0 0 340 318" className={`block h-auto w-full ${className}`} role="img" aria-label="Cash closing summary with sample takings split by cash, DuitNow QR, card terminal and online deposits, and a total for the day.">
      <rect x="0.5" y="0.5" width="339" height="317" rx="16" className={`${surface} ${hair}`} />
      <text x="20" y="32" fontSize="14" className={`${ink} font-bold`}>Cash closing</text>
      <rect x="258" y="16" width="62" height="22" rx="11" className={soft} />
      <text x="289" y="31" fontSize="9.5" textAnchor="middle" className={`${ink} font-semibold`}>Today</text>
      <path d="M0.5 52h339" className={hair} />
      {rows.map(([k, v], i) => {
        const y = 66 + i * 46;
        return (
          <g key={k}>
            <text x="20" y={y + 12} fontSize="11" className={`${ink} font-semibold`}>{k}</text>
            <text x="320" y={y + 12} fontSize="11" textAnchor="end" className={`${ink} font-semibold`}>RM{v}.00</text>
            <rect x="20" y={y + 22} width="300" height="6" rx="3" className={soft} />
            <rect x="20" y={y + 22} width={(300 * v) / 420} height="6" rx="3" className={i === 0 ? brand : "fill-blue-300 dark:fill-blue-800"} />
          </g>
        );
      })}
      <path d="M20 254h300" className={hair} />
      <text x="20" y="286" fontSize="11" className={mute}>Total for the day</text>
      <text x="320" y="291" fontSize="22" textAnchor="end" className={`${ink} font-extrabold`}>RM{total.toLocaleString("en-MY")}.00</text>
    </svg>
  );
}

/* ---------- flow infographic ---------- */

type GlyphName = "page" | "chat" | "counter" | "pay" | "doc" | "chart";
const GLYPHS: Record<GlyphName, ReactNode> = {
  page: <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M3 8h14M6 12h5" /></>,
  chat: <path d="M4 4.5h12v8.5H9.5L6 16v-3H4z" />,
  counter: <><rect x="5" y="3" width="10" height="5" rx="1" /><rect x="3" y="10" width="14" height="7" rx="1.5" /><path d="M8 13.5h4" /></>,
  pay: <><rect x="3" y="5" width="14" height="10" rx="2" /><path d="M3 9h14M6 12.5h3" /></>,
  doc: <><path d="M6 3h5.5L15 6.5V17H6z" /><path d="M8.5 10.5h4M8.5 13.5h4" /></>,
  chart: <path d="M4 16.5v-6M8.5 16.5v-11M13 16.5v-4M17 16.5V8" />,
};

function Glyph({ name }: { name: GlyphName }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
      <svg viewBox="0 0 20 20" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{GLYPHS[name]}</svg>
    </span>
  );
}

function FlowList({ title, rows }: { title: string; rows: [GlyphName, string, string][] }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">{title}</p>
      <ul className="mt-4 space-y-3">
        {rows.map(([g, k, v]) => (
          <li key={k} className="flex items-start gap-3">
            <Glyph name={g} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-950 dark:text-white">{k}</p>
              <p className="mt-0.5 text-sm leading-snug text-zinc-600 dark:text-zinc-400">{v}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FlowArrow() {
  return (
    <div aria-hidden="true" className="flex justify-center lg:block">
      <svg viewBox="0 0 48 16" className="h-4 w-12 rotate-90 text-blue-600 lg:rotate-0 dark:text-blue-400" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 8h42M38 3l6 5-6 5" />
      </svg>
    </div>
  );
}

/** Where bookings come from, the one calendar they land in, and what comes out the other side. */
export function RevenueInfographic({ className = "" }: { className?: string }) {
  return (
    <figure className={`rounded-2xl bk-panel border border-zinc-200 bg-zinc-50 p-6 sm:p-10 dark:border-zinc-800 dark:bg-zinc-900 ${className}`}>
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto_1fr_auto_1fr] lg:gap-8">
        <FlowList
          title="Bookings come in"
          rows={[
            ["page", "Your booking page", "One link for Instagram, Google and WhatsApp."],
            ["chat", "WhatsApp bot", "Customers book by chat. Included in Pro."],
            ["counter", "The counter", "Walk-ins and phone calls, entered by your staff."],
          ]}
        />
        <FlowArrow />
        <div className="rounded-2xl border border-blue-600 bg-white p-6 text-center dark:border-blue-500 dark:bg-zinc-950">
          <svg viewBox="0 0 120 84" aria-hidden="true" className="mx-auto h-auto w-28">
            <rect x="0.5" y="0.5" width="119" height="83" rx="9" className={`${surface} ${hair}`} />
            <path d="M0.5 18h119M30 18v66M60 18v66M90 18v66M0.5 40h119M0.5 62h119" className={hair} />
            <rect x="33" y="21" width="24" height="16" rx="3" className={brand} />
            <rect x="3" y="43" width="24" height="38" rx="3" className={brandMid} />
            <rect x="63" y="43" width="24" height="16" rx="3" className={soft} />
            <rect x="93" y="21" width="24" height="16" rx="3" className={soft} />
            <rect x="93.75" y="65.75" width="22.5" height="14.5" rx="3" className={`${brandSoft} ${brandLine}`} strokeDasharray="3 2" strokeWidth="1.5" />
          </svg>
          <p className="mt-4 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">One calendar</p>
          <p className="mx-auto mt-1.5 max-w-[16rem] text-sm leading-snug text-zinc-600 dark:text-zinc-400">Every slot can be sold once. It locks the moment it is taken, online or at the counter.</p>
        </div>
        <FlowArrow />
        <FlowList
          title="And the paperwork is done"
          rows={[
            ["pay", "Payments", "Deposits by DuitNow QR and FPX, into your own gateway account."],
            ["doc", "Invoices", "Emailed to the customer for every paid booking and counter sale."],
            ["chart", "Reports", "Sales, cash closing and exports, already added up."],
          ]}
        />
      </div>
      <figcaption className="sr-only">Bookings from the booking page, the WhatsApp bot and the counter all land in one calendar, which produces payments, invoices and reports.</figcaption>
    </figure>
  );
}

/* ---------- commission ---------- */

function CostChart({ founding }: { founding: boolean }) {
  const cap = COMMISSION_CAP_CENTS / 100;
  const pro = PLANS.pro.monthlyCents / 100;
  const capAt = cap / (COMMISSION_PCT / 100);
  const xMax = capAt * 2;
  const yMax = founding ? (xMax * LAUNCH_COMMISSION_PCT) / 100 : cap * 2;
  const px = (x: number) => 46 + (298 * x) / xMax;
  const py = (y: number) => 168 - (150 * y) / yMax;
  const cross = pro / ((LAUNCH_COMMISSION_PCT - COMMISSION_PCT) / 100);
  const rmk = (n: number) => `RM${Math.round(n).toLocaleString("en-MY")}`;
  const label = founding
    ? `Line chart of monthly cost against online bookings taken. The founding offer at ${LAUNCH_COMMISSION_PCT}% starts at RM0 and rises steadily. Pro at ${rmk(pro)} a month plus ${COMMISSION_PCT}% starts higher and flattens once the ${rmk(cap)} cap is reached. The two lines cross at about ${rmk(Math.round(cross / 1000) * 1000)} of online bookings a month.`
    : `Line chart of monthly commission against online bookings taken. Commission rises at ${COMMISSION_PCT}% until it reaches ${rmk(cap)}, at ${rmk(capAt)} of online bookings, and stays flat after that.`;
  return (
    <svg viewBox="0 0 360 220" className="block h-auto w-full" role="img" aria-label={label}>
      {[0, yMax / 2, yMax].map((v) => (
        <g key={v}>
          <path d={`M46 ${py(v)}H344`} className={hair} />
          <text x="40" y={py(v) + 3.5} fontSize="10" textAnchor="end" className={mute}>{rmk(v)}</text>
        </g>
      ))}
      {[0, xMax / 2, xMax].map((v, i) => (
        <text key={v} x={px(v)} y="186" fontSize="10" textAnchor={i === 0 ? "start" : i === 1 ? "middle" : "end"} className={mute}>{rmk(v)}</text>
      ))}
      <text x="195" y="208" fontSize="10" textAnchor="middle" className={`${mute} font-semibold`}>Online bookings taken in a month</text>
      {founding ? (
        <>
          <path d={`M${px(0)} ${py(pro)}L${px(capAt)} ${py(pro + cap)}H${px(xMax)}`} fill="none" className="stroke-zinc-400 dark:stroke-zinc-500" strokeWidth="2" strokeLinejoin="round" />
          <path d={`M${px(0)} ${py(0)}L${px(xMax)} ${py(yMax)}`} fill="none" className={brandLine} strokeWidth="2.5" strokeLinecap="round" />
          <path d={`M${px(cross)} ${py((cross * LAUNCH_COMMISSION_PCT) / 100)}V168`} className={hair} strokeDasharray="3 3" />
          <circle cx={px(cross)} cy={py((cross * LAUNCH_COMMISSION_PCT) / 100)} r="4.5" className={`${surface} ${brandLine}`} strokeWidth="2" />
          <text x={px(cross) - 9} y={py((cross * LAUNCH_COMMISSION_PCT) / 100) - 10} fontSize="10" textAnchor="end" className={`${ink} font-bold`}>Same cost</text>
          <text x={px(xMax * 0.74)} y={py(yMax * 0.8) - 2} fontSize="10" textAnchor="end" className={`${brandInk} font-bold`}>Founding offer, {LAUNCH_COMMISSION_PCT}%</text>
          <text x="344" y={py(pro + cap) + 15} fontSize="10" textAnchor="end" className={`${mute} font-semibold`}>Pro, {rmk(pro)} + {COMMISSION_PCT}% capped</text>
        </>
      ) : (
        <>
          <path d={`M${px(0)} ${py(0)}L${px(capAt)} ${py(cap)}H${px(xMax)}V${py(0)}Z`} className={brandSoft} />
          <path d={`M${px(0)} ${py(0)}L${px(capAt)} ${py(cap)}H${px(xMax)}`} fill="none" className={brandLine} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M${px(capAt)} ${py(cap)}V168`} className={hair} strokeDasharray="3 3" />
          <circle cx={px(capAt)} cy={py(cap)} r="4.5" className={`${surface} ${brandLine}`} strokeWidth="2" />
          <text x={px(capAt) + 8} y={py(cap) - 10} fontSize="10" className={`${brandInk} font-bold`}>Capped at {rmk(cap)}</text>
        </>
      )}
    </svg>
  );
}

/**
 * How commission works, drawn to scale on a RM40 booking paid online.
 * `standard`: 2%, capped per outlet per month. `founding`: 5% with no cap and no subscription for the year.
 */
export function CommissionGraphic({ variant = "standard", className = "" }: { variant?: "standard" | "founding"; className?: string }) {
  const founding = variant === "founding";
  const pct = founding ? LAUNCH_COMMISSION_PCT : COMMISSION_PCT;
  const booking = 40_00;
  const fee = (booking * pct) / 100;
  const facts: [string, string][] = founding
    ? [
        [`${pct}%`, "of each booking paid online, with no cap"],
        ["RM0", `Pro subscription for ${LAUNCH_MONTHS} months`],
        ["RM0", "on walk-ins, cash and counter sales"],
      ]
    : [
        [`${pct}%`, "of each booking a customer pays for online"],
        [whole(COMMISSION_CAP_CENTS), "the most you pay per outlet in a month"],
        ["RM0", "on walk-ins, cash and counter sales"],
      ];
  return (
    <figure className={`overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${className}`}>
      <div className="grid lg:grid-cols-[1.15fr_1fr]">
        <div className="p-6 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">A {whole(booking)} booking paid online</p>
          <div className="mt-5 flex h-12 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700" aria-hidden="true">
            <div className="flex-1 bg-zinc-100 dark:bg-zinc-800" />
            <div className="bg-blue-600 dark:bg-blue-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-4 flex items-start justify-between gap-6">
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">{money(booking - fee)}</p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">stays with the venue</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-extrabold tracking-tight text-blue-600 sm:text-3xl dark:text-blue-400">{money(fee)}</p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">to BookItLah, {pct}%</p>
            </div>
          </div>
          <dl className="mt-8 grid gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-3 dark:border-zinc-700 dark:bg-zinc-700">
            {facts.map(([k, v], i) => (
              <div key={i} className="flex flex-col-reverse justify-end bg-white p-4 dark:bg-zinc-900">
                <dt className="mt-1 text-sm leading-snug text-zinc-600 dark:text-zinc-400">{v}</dt>
                <dd className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-white">{k}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">The bar is drawn to scale. Payment gateway charges are separate and go to the gateway.</p>
        </div>
        <div className="border-t border-zinc-200 bg-zinc-50 p-6 sm:p-10 lg:border-l lg:border-t-0 dark:border-zinc-800 dark:bg-zinc-950">
          <p className="text-xs font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">{founding ? "Founding offer or Pro, by month" : "Commission in a month, per outlet"}</p>
          <div className="mx-auto mt-5 max-w-md">
            <CostChart founding={founding} />
          </div>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {founding
              ? `Below about RM5,000 of online bookings a month, the founding offer costs less than Pro. Above that, Pro at ${whole(PLANS.pro.monthlyCents)} with ${COMMISSION_PCT}% capped at ${whole(COMMISSION_CAP_CENTS)} works out cheaper, and you can move to it at any time.`
              : `Once an outlet takes ${whole((COMMISSION_CAP_CENTS / COMMISSION_PCT) * 100)} of online bookings in a month, commission stops at ${whole(COMMISSION_CAP_CENTS)}. Online bookings above that in the same month carry no further commission.`}
          </p>
        </div>
      </div>
    </figure>
  );
}

/* ---------- comparison ---------- */

const COMPARE: [string, string, string][] = [
  ["Taking a booking", "The customer messages, you check the diary, reply, then write it down.", "The customer picks a live slot on your booking page and it is on the calendar."],
  ["Double bookings", "Two people can be promised the same slot.", "A slot locks the moment it is taken, online or at the counter."],
  ["Deposits", "You wait for a transfer screenshot and match it by hand.", "The deposit is paid by DuitNow QR or FPX when the booking is made."],
  ["Check-in", "Staff look for the name in the diary.", "Staff scan the customer's QR ticket from any phone."],
  ["Invoices", "Written by hand when a customer asks.", "Emailed for every paid booking and counter sale."],
  ["End of the day", "Count the drawer and add up the book.", "Cash closing and reports are already added up."],
];

/** A paper diary and WhatsApp, next to the same jobs in BookItLah. Statements only, no statistics. */
export function ComparisonGraphic({ className = "" }: { className?: string }) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 ${className}`}>
      <div className="hidden grid-cols-[11rem_1fr_1fr] border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-widest md:grid dark:border-zinc-800 dark:bg-zinc-900">
        <span className="px-6 py-4 text-zinc-500 dark:text-zinc-400">The job</span>
        <span className="px-6 py-4 text-zinc-500 dark:text-zinc-400">Paper diary and WhatsApp</span>
        <span className="bk-brand bg-blue-600 px-6 py-4 text-white">BookItLah</span>
      </div>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {COMPARE.map(([job, before, after]) => (
          <li key={job} className="grid bg-white md:grid-cols-[11rem_1fr_1fr] dark:bg-zinc-950">
            <p className="px-5 pt-5 text-sm font-bold text-zinc-950 md:px-6 md:py-5 dark:text-white">{job}</p>
            <div className="flex gap-3 px-5 pt-3 md:px-6 md:py-5">
              <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="5.5" strokeDasharray="2.5 2.5" /></svg>
              <p className="text-sm leading-snug text-zinc-600 dark:text-zinc-400"><span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-400 md:hidden dark:text-zinc-500">Paper and WhatsApp</span>{before}</p>
            </div>
            <div className="flex gap-3 px-5 pb-5 pt-3 md:bg-blue-50/60 md:px-6 md:py-5 dark:md:bg-blue-950/30">
              <Tick className="mt-0.5 text-blue-600 dark:text-blue-400" />
              <p className="text-sm font-medium leading-snug text-zinc-900 dark:text-zinc-100"><span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wider text-blue-600 md:hidden dark:text-blue-400">BookItLah</span>{after}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- founding year timeline ---------- */

/** The founding venue year: sign up, connect HitPay, twelve months at 5%, two reminders, then a paid package at 2% capped. */
export function YearTimeline({ className = "" }: { className?: string }) {
  const pro = whole(PLANS.pro.monthlyCents);
  const starter = whole(PLANS.starter.monthlyCents);
  const steps: [string, string, string][] = [
    ["Day one", "Sign up", "Create your account, set up your venue and accept the one-year agreement on screen."],
    ["Day one", "Connect HitPay", "Your booking page opens once your own HitPay account is connected."],
    [`Months 1 to ${LAUNCH_MONTHS}`, "Year one", `Pro with RM0 subscription. ${LAUNCH_COMMISSION_PCT}% of bookings paid online, nothing on walk-ins or counter sales.`],
    ["Before the end", "Reminders at 60 and 30 days", "You choose Pro, Starter or to leave. If you make no choice, the account continues on Pro."],
    ["After the year", "Standard terms", `Pro at ${pro} or Starter at ${starter} a month, with ${COMMISSION_PCT}% capped at ${whole(COMMISSION_CAP_CENTS)} per outlet. Or leave at no cost.`],
  ];
  const months = Array.from({ length: LAUNCH_MONTHS }, (_, i) => i + 1);
  return (
    <div className={className}>
      <div aria-hidden="true" className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-end gap-1 sm:gap-1.5">
          {months.map((m) => {
            const remind = m > LAUNCH_MONTHS - 2;
            return (
              <div key={m} className="min-w-0 flex-1">
                <div className="flex h-5 items-center justify-center">
                  {remind ? <span className="h-2 w-2 rounded-full bg-zinc-950 ring-2 ring-white dark:bg-white dark:ring-zinc-900" /> : null}
                </div>
                <div className={`h-3 rounded-sm sm:h-4 ${remind ? "bg-blue-400 dark:bg-blue-700" : "bg-blue-600 dark:bg-blue-500"}`} />
                <p className="mt-2 text-center text-[10px] font-semibold tabular-nums text-zinc-500 sm:text-xs dark:text-zinc-400">{m}</p>
              </div>
            );
          })}
          {[0, 1, 2].map((m) => (
            <div key={`a${m}`} className="min-w-0 flex-1">
              <div className="h-5" />
              <div className="h-3 rounded-sm border border-dashed border-zinc-300 bg-zinc-100 sm:h-4 dark:border-zinc-600 dark:bg-zinc-800" />
              <p className="mt-2 text-center text-[10px] font-semibold text-zinc-400 sm:text-xs dark:text-zinc-500">{m === 1 ? "after" : "\u00a0"}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-zinc-200 pt-4 text-xs font-semibold text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-blue-600 dark:bg-blue-500" />Free year at {LAUNCH_COMMISSION_PCT}%</span>
          <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-zinc-950 dark:bg-white" />Reminder, 60 and 30 days before the end</span>
          <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-zinc-400 bg-zinc-100 dark:border-zinc-500 dark:bg-zinc-800" />Paid package at {COMMISSION_PCT}% capped</span>
        </div>
      </div>
      <ol className="mt-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map(([when, title, text], i) => (
          <li key={title} className="border-t-2 border-zinc-950 pt-4 dark:border-white">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400"><span className="tabular-nums">0{i + 1}</span> <span className="text-zinc-500 dark:text-zinc-400">{when}</span></p>
            <p className="mt-2 text-base font-bold text-zinc-950 dark:text-white">{title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
