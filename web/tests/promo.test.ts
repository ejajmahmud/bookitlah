import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../lib/accounts";
import { BookingError, createBooking, releaseExpiredHolds } from "../lib/booking";
import { q, q1 } from "../lib/db";
import { createBusiness } from "../lib/onboarding";
import { normPromoCode, redeemPromo, validatePromo } from "../lib/promo";
import { addDays, myNow, seal } from "../lib/util";

const tomorrow = addDays(myNow().date, 1);
const db = { query: q };

async function setup(name: string, plan = "pro") {
  const user = await createUser({ name: "Owner", email: `${name}@example.test`, password: "Passw0rd!x" });
  const { business, outlet } = await createBusiness(user, { name: `${name} Arena`, category: "sports", units: 2, plan });
  const service = await q1<any>("SELECT * FROM services WHERE outlet_id = $1 ORDER BY sort LIMIT 1", [outlet.id]);
  return { user, business, outlet, service: service! };
}

async function addPromo(outletId: string, code: string, over: Record<string, any> = {}) {
  const p = { kind: "percent", value: 10, max_uses: null, starts_on: null, ends_on: null, min_cents: 0, active: true, ...over };
  return (
    await q<any>(
      "INSERT INTO promo_codes (outlet_id, code, kind, value, max_uses, starts_on, ends_on, min_cents, active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
      [outletId, code, p.kind, p.value, p.max_uses, p.starts_on, p.ends_on, p.min_cents, p.active]
    )
  )[0];
}

const used = async (id: string) => (await q1<any>("SELECT used FROM promo_codes WHERE id = $1", [id])).used as number;
const isPromoError = (e: any) => e instanceof BookingError && e.code === "PROMO";
const customer = { name: "Ali", phone: "0123456789" };

test("codes are normalised to upper case letters and digits", () => {
  assert.equal(normPromoCode(" raya10 "), "RAYA10");
  assert.equal(normPromoCode("ra ya 10"), "RAYA10");
  assert.equal(normPromoCode("ab"), "");
  assert.equal(normPromoCode("RAYA-10"), "");
  assert.equal(normPromoCode("A".repeat(21)), "");
  assert.equal(normPromoCode(null), "");
});

test("percent discount is taken off the price and stored on the booking", async () => {
  const { business, outlet, service } = await setup("promopct");
  const promo = await addPromo(outlet.id, "SAVE25", { value: 25 });
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "SAVE25" });
  assert.equal(service.price_cents, 80_00);
  assert.equal(booking.discount_cents, 20_00);
  assert.equal(booking.price_cents, 60_00);
  assert.equal(booking.promo_code, "SAVE25");
  assert.equal(await used(promo.id), 1);
  // no code: full price, nothing stored
  const plain = (await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 660, customer, source: "online" })).booking;
  assert.equal(plain.price_cents, 80_00);
  assert.equal(plain.discount_cents, 0);
  assert.equal(plain.promo_code, "");
  // a blank field is the same as no code
  const blank = (await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 720, customer, source: "online", promoCode: "   " })).booking;
  assert.equal(blank.discount_cents, 0);
  assert.equal(await used(promo.id), 1);
});

test("fixed discount is in whole ringgit and never exceeds the price", async () => {
  const { business, outlet, service } = await setup("promofix");
  await addPromo(outlet.id, "RM15OFF", { kind: "fixed", value: 15 });
  await addPromo(outlet.id, "FREEPLAY", { kind: "fixed", value: 500 });
  const a = (await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "RM15OFF" })).booking;
  assert.equal(a.discount_cents, 15_00);
  assert.equal(a.price_cents, 65_00);
  const b = (await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 660, customer, source: "online", promoCode: "FREEPLAY" })).booking;
  assert.equal(b.discount_cents, 80_00, "capped at the price");
  assert.equal(b.price_cents, 0);
  assert.equal(b.status, "confirmed");
});

test("discount applies after add-ons and peak pricing", async () => {
  const { business, outlet, service } = await setup("promoaddon");
  await addPromo(outlet.id, "HALF", { value: 50 });
  const addon = (await q<any>("INSERT INTO addons (outlet_id, name, price_cents) VALUES ($1, 'Racket', 1000) RETURNING *", [outlet.id]))[0];
  await q("INSERT INTO price_rules (outlet_id, name, days, start_min, end_min, adjust_pct) VALUES ($1,'Peak',$2,1080,1320,25)", [outlet.id, JSON.stringify([0, 1, 2, 3, 4, 5, 6])]);
  const { booking } = await createBooking({ outlet, business, serviceId: service.id, date: tomorrow, startMin: 1080, customer, source: "online", addonIds: [addon.id], promoCode: "HALF" });
  // RM80 + 25% = RM100, plus RM10 add-on = RM110, half off = RM55
  assert.equal(booking.discount_cents, 55_00);
  assert.equal(booking.price_cents, 55_00);
});

test("start and end dates are checked against the booking date", async () => {
  const { business, outlet, service } = await setup("promodate");
  const today = myNow().date;
  const ended = await addPromo(outlet.id, "ENDED", { ends_on: today });
  await addPromo(outlet.id, "LATER", { starts_on: addDays(today, 3) });
  await addPromo(outlet.id, "WINDOW", { starts_on: tomorrow, ends_on: tomorrow });
  const base = { outlet, business, serviceId: service.id, customer, source: "online" as const };
  // the code is still running today, but the booking is for tomorrow
  await assert.rejects(createBooking({ ...base, date: tomorrow, startMin: 600, promoCode: "ENDED" }), isPromoError);
  await assert.rejects(createBooking({ ...base, date: tomorrow, startMin: 600, promoCode: "LATER" }), isPromoError);
  assert.equal(await used(ended.id), 0);
  // inclusive on both ends
  const ok = (await createBooking({ ...base, date: tomorrow, startMin: 600, promoCode: "WINDOW" })).booking;
  assert.equal(ok.discount_cents, 8_00);
  const later = (await createBooking({ ...base, date: addDays(today, 3), startMin: 600, promoCode: "LATER" })).booking;
  assert.equal(later.discount_cents, 8_00);
  await assert.rejects(createBooking({ ...base, date: addDays(today, 2), startMin: 600, promoCode: "WINDOW" }), isPromoError);
  assert.deepEqual(await validatePromo(db, outlet.id, "ENDED", 8000, tomorrow), { ok: false, reason: "EXPIRED" });
  assert.deepEqual(await validatePromo(db, outlet.id, "LATER", 8000, tomorrow), { ok: false, reason: "NOT_STARTED" });
});

test("the use limit holds under repeated and concurrent use", async () => {
  const { business, outlet, service } = await setup("promomax");
  const promo = await addPromo(outlet.id, "FIRST2", { max_uses: 2 });
  const base = { outlet, business, serviceId: service.id, date: tomorrow, customer, source: "online" as const, promoCode: "FIRST2" };
  await createBooking({ ...base, startMin: 600 });
  await createBooking({ ...base, startMin: 660 });
  await assert.rejects(createBooking({ ...base, startMin: 720 }), isPromoError);
  assert.equal(await used(promo.id), 2);
  assert.deepEqual(await validatePromo(db, outlet.id, "FIRST2", 8000, tomorrow), { ok: false, reason: "USED_UP" });
  assert.equal(await redeemPromo(db, promo.id), null, "redeem refuses to pass the limit");
  assert.equal(await used(promo.id), 2);
  // the refused booking left nothing behind
  assert.equal((await q("SELECT 1 FROM bookings WHERE outlet_id = $1 AND start_min = 720", [outlet.id])).length, 0);
  assert.equal((await q("SELECT 1 FROM booking_slots s JOIN resources r ON r.id = s.resource_id WHERE r.outlet_id = $1 AND s.slot_min = 720", [outlet.id])).length, 0);

  // five requests at five different times race for a single use
  const one = await addPromo(outlet.id, "ONLYONE", { max_uses: 1 });
  const results = await Promise.all(
    [0, 1, 2, 3, 4].map((i) => createBooking({ ...base, promoCode: "ONLYONE", startMin: 780 + i * 60 }).then(() => "ok", (e) => e.code))
  );
  assert.equal(results.filter((r) => r === "ok").length, 1);
  assert.equal(results.filter((r) => r === "PROMO").length, 4);
  assert.equal(await used(one.id), 1);
});

test("minimum spend is respected", async () => {
  const { business, outlet, service } = await setup("promomin");
  await addPromo(outlet.id, "BIG", { min_cents: 100_00 });
  await addPromo(outlet.id, "EXACT", { min_cents: 80_00 });
  const base = { outlet, business, serviceId: service.id, date: tomorrow, customer, source: "online" as const };
  await assert.rejects(createBooking({ ...base, startMin: 600, promoCode: "BIG" }), isPromoError);
  assert.deepEqual(await validatePromo(db, outlet.id, "BIG", 8000, tomorrow), { ok: false, reason: "MIN_SPEND" });
  const ok = (await createBooking({ ...base, startMin: 600, promoCode: "EXACT" })).booking;
  assert.equal(ok.discount_cents, 8_00);
});

test("codes match in any case, and unknown, malformed or inactive codes are refused", async () => {
  const { business, outlet, service } = await setup("promocase");
  const promo = await addPromo(outlet.id, "RAYA10");
  const off = await addPromo(outlet.id, "OLDCODE", { active: false });
  const base = { outlet, business, serviceId: service.id, date: tomorrow, customer, source: "online" as const };
  const b = (await createBooking({ ...base, startMin: 600, promoCode: " raya10 " })).booking;
  assert.equal(b.promo_code, "RAYA10");
  assert.equal(b.discount_cents, 8_00);
  assert.equal(await used(promo.id), 1);
  await assert.rejects(createBooking({ ...base, startMin: 660, promoCode: "NOPE99" }), isPromoError);
  await assert.rejects(createBooking({ ...base, startMin: 660, promoCode: "x" }), isPromoError);
  await assert.rejects(createBooking({ ...base, startMin: 660, promoCode: "' OR 1=1 --" }), isPromoError);
  await assert.rejects(createBooking({ ...base, startMin: 660, promoCode: "oldcode" }), isPromoError);
  assert.equal(await used(off.id), 0);
  assert.equal(await redeemPromo(db, off.id), null, "an inactive code cannot be redeemed");
});

test("another outlet's code is rejected", async () => {
  const a = await setup("promoa");
  const b = await setup("promob");
  const theirs = await addPromo(a.outlet.id, "ONLYA", { value: 50 });
  await assert.rejects(
    createBooking({ outlet: b.outlet, business: b.business, serviceId: b.service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "ONLYA" }),
    isPromoError
  );
  assert.deepEqual(await validatePromo(db, b.outlet.id, "ONLYA", 8000, tomorrow), { ok: false, reason: "NOT_FOUND" });
  assert.equal(await used(theirs.id), 0);
  // the same code text can exist separately at each outlet
  const mine = await addPromo(b.outlet.id, "ONLYA", { value: 10 });
  const { booking } = await createBooking({ outlet: b.outlet, business: b.business, serviceId: b.service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "ONLYA" });
  assert.equal(booking.discount_cents, 8_00);
  assert.equal(await used(mine.id), 1);
  assert.equal(await used(theirs.id), 0);
});

test("counter bookings ignore promo codes", async () => {
  const { business, outlet, service } = await setup("promocounter");
  const promo = await addPromo(outlet.id, "SAVE25", { value: 25 });
  const base = { outlet, business, serviceId: service.id, date: tomorrow, customer, source: "counter" as const };
  const a = (await createBooking({ ...base, startMin: 600, promoCode: "SAVE25" })).booking;
  assert.equal(a.price_cents, 80_00);
  assert.equal(a.discount_cents, 0);
  assert.equal(a.promo_code, "");
  // even a bad code does not block the counter
  const b = (await createBooking({ ...base, startMin: 660, promoCode: "NOPE99" })).booking;
  assert.equal(b.price_cents, 80_00);
  const c = (await createBooking({ ...base, startMin: 720, promoCode: "SAVE25", priceCentsOverride: 50_00 })).booking;
  assert.equal(c.price_cents, 50_00);
  assert.equal(await used(promo.id), 0);
});

test("the deposit is worked out on the discounted price", async () => {
  const { business, outlet, service } = await setup("promodep");
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  await addPromo(outlet.id, "SAVE25", { value: 25 });
  const { booking } = await createBooking({ outlet: live, business, serviceId: service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "SAVE25" });
  assert.equal(booking.price_cents, 60_00);
  assert.equal(booking.deposit_cents, 30_00, "50% of RM60, not of RM80");
  assert.equal(booking.status, "pending");

  // launch offer venues take the full discounted price online
  const l = await setup("promolaunch");
  await q("UPDATE businesses SET plan = 'launch' WHERE id = $1", [l.business.id]);
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [l.outlet.id, seal("k"), seal("s")]);
  const lLive = await q1<any>("SELECT * FROM outlets WHERE id = $1", [l.outlet.id]);
  const lBiz = await q1<any>("SELECT * FROM businesses WHERE id = $1", [l.business.id]);
  await addPromo(l.outlet.id, "SAVE25", { value: 25 });
  const lb = (await createBooking({ outlet: lLive, business: lBiz, serviceId: l.service.id, date: tomorrow, startMin: 600, customer, source: "online", promoCode: "SAVE25" })).booking;
  assert.equal(lBiz.plan, "launch");
  assert.equal(lb.price_cents, 60_00);
  assert.equal(lb.deposit_cents, 60_00);
  assert.equal(lb.price_cents + lb.discount_cents, l.service.price_cents);
});

test("a booking that fails does not consume a use", async () => {
  const { business, outlet, service } = await setup("promofail");
  await q("UPDATE resources SET active = false WHERE outlet_id = $1 AND sort = 2", [outlet.id]);
  const promo = await addPromo(outlet.id, "ONCE", { max_uses: 1 });
  const base = { outlet, business, serviceId: service.id, date: tomorrow, customer, source: "online" as const };
  await createBooking({ ...base, startMin: 600 });
  await assert.rejects(createBooking({ ...base, startMin: 600, promoCode: "ONCE" }), (e: any) => e.code === "SLOT_TAKEN");
  await assert.rejects(createBooking({ ...base, startMin: 300, promoCode: "ONCE" }), (e: any) => e.code === "CLOSED");
  assert.equal(await used(promo.id), 0);

  // several requests race for the last court with the same code: one booking, one use
  const many = await addPromo(outlet.id, "RACE", { max_uses: 10 });
  const results = await Promise.all(
    [1, 2, 3, 4, 5].map((n) => createBooking({ ...base, startMin: 720, promoCode: "RACE", customer: { name: `C${n}`, phone: `01200000${n}0` } }).then(() => "ok", (e) => e.code))
  );
  assert.equal(results.filter((r) => r === "ok").length, 1);
  assert.equal(results.filter((r) => r === "SLOT_TAKEN").length, 4);
  assert.equal(await used(many.id), 1);

  // the single use is still there for a booking that works
  const ok = (await createBooking({ ...base, startMin: 660, promoCode: "ONCE" })).booking;
  assert.equal(ok.discount_cents, 8_00);
  assert.equal(await used(promo.id), 1);
});

test("an unpaid hold that expires gives its use back", async () => {
  const { business, outlet, service } = await setup("promohold");
  await q("UPDATE outlets SET gateway_active = true, hitpay_key_enc = $2, hitpay_salt_enc = $3 WHERE id = $1", [outlet.id, seal("k"), seal("s")]);
  const live = await q1<any>("SELECT * FROM outlets WHERE id = $1", [outlet.id]);
  const promo = await addPromo(outlet.id, "ONCE", { max_uses: 1 });
  const base = { outlet: live, business, serviceId: service.id, date: tomorrow, customer, source: "online" as const, promoCode: "ONCE" };
  const { booking } = await createBooking({ ...base, startMin: 600 });
  assert.equal(booking.status, "pending");
  assert.equal(await used(promo.id), 1);
  await assert.rejects(createBooking({ ...base, startMin: 660 }), isPromoError);
  await q("UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1", [booking.id]);
  assert.equal(await releaseExpiredHolds(), 1);
  assert.equal(await used(promo.id), 0);
  const again = (await createBooking({ ...base, startMin: 660 })).booking;
  assert.equal(again.discount_cents, 8_00);
  assert.equal(await used(promo.id), 1);
});
