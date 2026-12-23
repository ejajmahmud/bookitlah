import assert from "node:assert/strict";
import { test } from "node:test";
import { jsonLdString, openingHoursSpec, schemaType, venueJsonLd } from "../lib/jsonld";
import { canCustomerMove, farEnough, MAX_CUSTOMER_MOVES, moveRefusalText } from "../lib/selfservice";
import { addDays, instantOf, myNow } from "../lib/util";

const BASE = "https://www.bookitlah.my";

function venue(over: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return {
    outlet: {
      slug: "smash-arena",
      name: "Smash Arena",
      category: "sports",
      description: "Six badminton courts.",
      cover_image: "/uploads/smash.jpg",
      phone: "60123456789",
      address: "12 Jalan Tun Razak",
      area: "Kuala Lumpur",
      lat: 3.139,
      lng: 101.6869,
      open_hours: { "0": [], "1": [[600, 1320]], "2": [[600, 780], [840, 1440]] },
      ...over,
    },
    services: [
      { price_cents: 4000, active: true },
      { price_cents: 2500, active: true },
      { price_cents: 100, active: false },
    ],
    rating: null,
    reviewCount: 0,
    ...extra,
  };
}

test("venue categories map to schema.org types", () => {
  assert.equal(schemaType("sports"), "SportsActivityLocation");
  assert.equal(schemaType("barber"), "HairSalon");
  assert.equal(schemaType("salon"), "BeautySalon");
  assert.equal(schemaType("gaming"), "EntertainmentBusiness");
  assert.equal(schemaType("other"), "LocalBusiness");
  assert.equal(schemaType(undefined), "LocalBusiness");
  assert.equal(venueJsonLd(venue({ category: "barber" }), BASE)["@type"], "HairSalon");
});

test("venue data carries address, absolute image, geo and price range", () => {
  const d: any = venueJsonLd(venue(), `${BASE}/`);
  assert.equal(d.url, `${BASE}/v/smash-arena`);
  assert.equal(d.image, `${BASE}/uploads/smash.jpg`);
  assert.equal(d.telephone, "60123456789");
  assert.deepEqual(d.address, { "@type": "PostalAddress", addressCountry: "MY", streetAddress: "12 Jalan Tun Razak", addressLocality: "Kuala Lumpur" });
  assert.deepEqual(d.geo, { "@type": "GeoCoordinates", latitude: 3.139, longitude: 101.6869 });
  assert.equal(d.priceRange, "RM25.00 - RM40.00", "inactive services are ignored");
  const remote: any = venueJsonLd(venue({ cover_image: "https://cdn.example.test/a.jpg", lat: null, lng: null }), BASE);
  assert.equal(remote.image, "https://cdn.example.test/a.jpg");
  assert.equal("geo" in remote, false);
});

test("opening hours become one entry per open interval", () => {
  const spec = openingHoursSpec({ "0": [], "1": [[600, 1320]], "2": [[600, 780], [840, 1440]], "3": [[700, 700]] });
  assert.deepEqual(spec, [
    { "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Monday", opens: "10:00", closes: "22:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Tuesday", opens: "10:00", closes: "13:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Tuesday", opens: "14:00", closes: "23:59" },
  ]);
  assert.deepEqual(openingHoursSpec(null), []);
  assert.equal("openingHoursSpecification" in venueJsonLd(venue({ open_hours: {} }), BASE), false);
});

test("aggregateRating appears only when there is a review", () => {
  assert.equal("aggregateRating" in venueJsonLd(venue(), BASE), false);
  assert.equal("aggregateRating" in venueJsonLd(venue({}, { rating: 4.5, reviewCount: 0 }), BASE), false);
  const d: any = venueJsonLd(venue({}, { rating: 4.5, reviewCount: 3 }), BASE);
  assert.equal(d.aggregateRating.ratingValue, 4.5);
  assert.equal(d.aggregateRating.reviewCount, 3);
});

test("a script tag in the venue name cannot break out of the JSON", () => {
  const name = 'Evil</script><script>alert(1)</script> & Co';
  const out = jsonLdString(venueJsonLd(venue({ name, description: "<!-- x -->" }), BASE));
  assert.equal(out.includes("<"), false);
  assert.equal(out.includes(">"), false);
  assert.equal(out.toLowerCase().includes("</script"), false);
  assert.ok(out.includes("\\u003c/script\\u003e"));
  assert.equal(JSON.parse(out).name, name, "the value survives the escaping");
});

// A slot three days out, with the cancel window measured from a fixed clock.
const date = addDays(myNow().date, 3);
const slot = instantOf(date, 600).getTime();
const booking = (over: Record<string, unknown> = {}) => ({ status: "confirmed", date, start_min: 600, cancel_hours: 12, service_id: "svc", moved_count: 0, ...over });

test("a customer can move a booking that is far enough away", () => {
  assert.deepEqual(canCustomerMove(booking()), { ok: true });
  assert.deepEqual(canCustomerMove(booking({ status: "pending", moved_count: 1 })), { ok: true });
  assert.deepEqual(canCustomerMove(booking(), slot - 12 * 3600_000), { ok: true }, "exactly on the limit is allowed");
});

test("moving is refused too close to the slot", () => {
  assert.deepEqual(canCustomerMove(booking(), slot - 12 * 3600_000 + 1), { ok: false, reason: "TOO_LATE" });
  assert.deepEqual(canCustomerMove(booking({ cancel_hours: 96 })), { ok: false, reason: "TOO_LATE" });
  assert.equal(farEnough(date, 600, 12, slot - 13 * 3600_000), true);
  assert.equal(farEnough(date, 600, 12, slot - 11 * 3600_000), false);
});

test("moving is refused after two moves", () => {
  assert.equal(MAX_CUSTOMER_MOVES, 2);
  assert.deepEqual(canCustomerMove(booking({ moved_count: 2 })), { ok: false, reason: "LIMIT" });
  assert.deepEqual(canCustomerMove(booking({ moved_count: 5 })), { ok: false, reason: "LIMIT" });
});

test("moving is refused for the wrong status", () => {
  for (const status of ["cancelled", "checked_in", "completed", "no_show", "expired"]) {
    assert.deepEqual(canCustomerMove(booking({ status })), { ok: false, reason: "STATUS" }, status);
  }
  assert.deepEqual(canCustomerMove(null), { ok: false, reason: "STATUS" });
});

test("a booking whose service was deleted cannot be moved online", () => {
  assert.deepEqual(canCustomerMove(booking({ service_id: null })), { ok: false, reason: "NO_SERVICE" });
  assert.equal(moveRefusalText("NO_SERVICE", booking()), "Contact the venue to change this booking.");
});

test("refusal messages are plain and carry no long dashes", () => {
  for (const r of ["STATUS", "TOO_LATE", "NO_SERVICE", "LIMIT"] as const) {
    const text = moveRefusalText(r, booking());
    assert.ok(text.length > 10);
    assert.equal(/[\u2013\u2014]/.test(text), false);
  }
});
