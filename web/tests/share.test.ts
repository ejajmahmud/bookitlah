import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bookingUrl,
  buttonSnippet,
  caption,
  captions,
  DEFAULT_ACCENT,
  embedUrl,
  escAttr,
  hoursSummary,
  iframeSnippet,
  safeAccent,
  safeTheme,
  shortLink,
  textOn,
  whatsappShareUrl,
} from "../lib/share";

const BASE = "https://www.bookitlah.my";
const NASTY = `Ali's "Arena" <script>alert(1)</script> & Co`;

test("accent colours are strictly validated", () => {
  assert.equal(safeAccent("FF8800"), "ff8800");
  assert.equal(safeAccent("0a0a0a"), "0a0a0a");
  for (const bad of ["", "fff", "#ff8800", "ff88000", "gggggg", "ff8800;background:url(x)", 'ff88"0', " ff8800", "ff8800\n", undefined, null, 123456, ["ff8800"]]) {
    assert.equal(safeAccent(bad), DEFAULT_ACCENT, `rejected ${JSON.stringify(bad)}`);
  }
});

test("theme falls back to light", () => {
  assert.equal(safeTheme("dark"), "dark");
  assert.equal(safeTheme("light"), "light");
  assert.equal(safeTheme("DARK"), "light");
  assert.equal(safeTheme('dark" onload="x'), "light");
  assert.equal(safeTheme(undefined), "light");
});

test("text on the accent stays readable", () => {
  assert.equal(textOn("2563eb"), "#ffffff");
  assert.equal(textOn("000000"), "#ffffff");
  assert.equal(textOn("ffffff"), "#111827");
  assert.equal(textOn("fde047"), "#111827");
  assert.equal(textOn("nonsense"), "#ffffff");
});

test("booking and embed urls", () => {
  assert.equal(bookingUrl(`${BASE}/`, "smash-arena"), `${BASE}/v/smash-arena`);
  assert.equal(embedUrl(BASE, "smash-arena"), `${BASE}/embed/smash-arena`);
  assert.equal(embedUrl(BASE, "smash-arena", { theme: "dark", accent: "FF8800" }), `${BASE}/embed/smash-arena?theme=dark&accent=ff8800`);
  assert.equal(embedUrl(BASE, "smash-arena", { theme: "pink", accent: "red" }), `${BASE}/embed/smash-arena`);
  // A slug can never add a path segment or a query of its own.
  assert.equal(bookingUrl(BASE, 'a/b?c="d'), `${BASE}/v/a%2Fb%3Fc%3D%22d`);
  assert.equal(shortLink("https://www.bookitlah.my/v/smash-arena"), "bookitlah.my/v/smash-arena");
});

test("captions carry the venue name and the link in three languages", () => {
  const url = bookingUrl(BASE, "smash-arena");
  const all = captions("Smash Arena", url);
  assert.deepEqual(all.map((c) => c.lang), ["en", "ms", "zh"]);
  for (const c of all) {
    assert.ok(c.text.includes("Smash Arena"), c.lang);
    assert.ok(c.text.endsWith(url), c.lang);
    assert.ok(!c.text.includes("\u2014"), "no em dash");
    assert.ok(c.text.length < 160, "short enough for a bio or a status");
  }
  assert.ok(caption("ms", "Smash Arena", url).startsWith("Tempah Smash Arena"));
  assert.ok(caption("zh", "Smash Arena", url).startsWith("在线预订 Smash Arena"));
  assert.equal(caption("en", "  Smash\n Arena ", url), caption("en", "Smash Arena", url));
});

test("whatsapp link is correctly encoded", () => {
  const msg = caption("en", "Ali & Sons #1 Court?", `${BASE}/v/ali-sons`);
  const link = whatsappShareUrl(msg);
  assert.ok(link.startsWith("https://wa.me/?text="));
  const query = link.slice("https://wa.me/?".length);
  // The whole message is one parameter: nothing in it may start a new one or a fragment.
  assert.ok(!/[&#? ]/.test(query.slice("text=".length)));
  assert.equal(new URL(link).searchParams.get("text"), msg);
  assert.equal([...new URL(link).searchParams.keys()].length, 1);
  assert.equal(new URL(link).hash, "");
  const zh = caption("zh", "羽球馆", `${BASE}/v/yu`);
  assert.equal(new URL(whatsappShareUrl(zh)).searchParams.get("text"), zh);
});

test("iframe snippet has the right url and survives a hostile venue name", () => {
  const plain = iframeSnippet({ appBase: BASE, slug: "smash-arena", venueName: "Smash Arena" });
  assert.ok(plain.includes(`src="${BASE}/embed/smash-arena"`));
  assert.ok(plain.includes('title="Book Smash Arena online"'));
  assert.ok(plain.startsWith("<iframe ") && plain.endsWith("></iframe>"));

  const themed = iframeSnippet({ appBase: BASE, slug: "smash-arena", venueName: "Smash Arena", theme: "dark", accent: "ff8800" });
  assert.ok(themed.includes(`src="${BASE}/embed/smash-arena?theme=dark&amp;accent=ff8800"`));

  const s = iframeSnippet({ appBase: BASE, slug: "smash-arena", venueName: NASTY, accent: '"><script>', theme: "x" });
  assert.ok(!s.includes("<script"));
  assert.ok(!s.includes("Ali's"));
  assert.ok(s.includes("Ali&#39;s &quot;Arena&quot; &lt;script&gt;"));
  // Only the tags we wrote, and every attribute value is still closed where we closed it.
  assert.equal((s.match(/</g) ?? []).length, 2);
  assert.equal((s.match(/>/g) ?? []).length, 2);
  assert.equal((s.match(/"/g) ?? []).length, 12);
  assert.ok(s.includes(`src="${BASE}/embed/smash-arena"`));
});

test("button snippet has the right url and survives a hostile venue name", () => {
  const plain = buttonSnippet({ appBase: BASE, slug: "smash-arena", venueName: "Smash Arena" });
  assert.ok(plain.includes(`href="${BASE}/v/smash-arena"`));
  assert.ok(plain.includes('target="_blank" rel="noopener"'));
  assert.ok(plain.includes("background:#2563eb"));
  assert.ok(plain.includes("text-decoration:none"));
  assert.ok(plain.endsWith(">Book now</a>"));

  const s = buttonSnippet({ appBase: BASE, slug: "smash-arena", venueName: NASTY, accent: "red;background:url(//evil)", label: "<b>Book</b>" });
  assert.ok(!s.includes("<script") && !s.includes("<b>"));
  assert.ok(!s.includes("evil"));
  assert.ok(s.includes("background:#2563eb"));
  assert.ok(s.includes("&lt;b&gt;Book&lt;/b&gt;</a>"));
  assert.equal((s.match(/</g) ?? []).length, 2);
  assert.equal((s.match(/>/g) ?? []).length, 2);
  assert.equal((s.match(/"/g) ?? []).length, 10);

  const light = buttonSnippet({ appBase: BASE, slug: "x", venueName: "X", accent: "FDE047" });
  assert.ok(light.includes("background:#fde047") && light.includes("color:#111827"));
});

test("escAttr covers every character that can end an attribute or start a tag", () => {
  assert.equal(escAttr(`<>&"'\``), "&lt;&gt;&amp;&quot;&#39;&#96;");
  assert.equal(escAttr(null), "");
});

test("opening hours are grouped into readable runs", () => {
  const all = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [[600, 1320]]]));
  assert.deepEqual(hoursSummary(all), [{ days: "Every day", hours: "10am to 10pm" }]);

  const mixed = { "1": [[540, 1050]], "2": [[540, 1050]], "3": [[540, 1050]], "4": [[540, 1050]], "5": [[540, 720], [840, 1380]], "6": [[600, 1440]], "0": [] };
  assert.deepEqual(hoursSummary(mixed), [
    { days: "Mon to Thu", hours: "9am to 5:30pm" },
    { days: "Fri", hours: "9am to 12pm, 2pm to 11pm" },
    { days: "Sat", hours: "10am to 12am" },
    { days: "Sun", hours: "Closed" },
  ]);

  assert.deepEqual(hoursSummary({ "6": [[600, 900]], "0": [[600, 900]] }), [
    { days: "Mon to Fri", hours: "Closed" },
    { days: "Sat, Sun", hours: "10am to 3pm" },
  ]);
  // Bad data never throws.
  assert.deepEqual(hoursSummary(null), [{ days: "Mon to Sun", hours: "Closed" }]);
  assert.deepEqual(hoursSummary({ "1": "x", "2": [[5, 1], ["a", "b"]] }), [{ days: "Mon to Sun", hours: "Closed" }]);
});
