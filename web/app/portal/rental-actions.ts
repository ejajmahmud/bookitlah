"use server";

import { BookingError } from "@/lib/booking";
import { q, q1 } from "@/lib/db";
import { back, int, str } from "@/lib/form";
import { sendBookingConfirmation } from "@/lib/messages";
import { cancelRental, collectRental, createRental, RentalError, returnRental } from "@/lib/rentals";
import { audit, portalCtx } from "@/lib/session";
import { isDate, normPhone, parseHhmm, toCents } from "@/lib/util";

const MAX_PHOTO = 4 * 1024 * 1024;

function sniff(b: Buffer) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function saveItemAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const here = "/portal/dresses";
  const id = str(fd, "id", 60);
  const name = str(fd, "name", 80);
  if (name.length < 2) back(here, { err: "Enter a name for the dress." });
  const days = Math.min(30, Math.max(1, int(fd, "days", 3)));
  const vals = [name, str(fd, "code", 20), str(fd, "category", 40), str(fd, "size", 20), str(fd, "colour", 30), toCents(str(fd, "fee")), toCents(str(fd, "deposit")), days, str(fd, "notes", 200), str(fd, "active") !== "0"];
  let itemId = id;
  if (id) {
    const done = await q1<any>("UPDATE rental_items SET name=$1, code=$2, category=$3, size=$4, colour=$5, fee_cents=$6, deposit_cents=$7, days=$8, notes=$9, active=$10 WHERE id=$11 AND outlet_id=$12 RETURNING id", [...vals, id, ctx.outlet.id]);
    if (!done) back(here, { err: "That dress was not found." });
  } else {
    itemId = (await q1<any>("INSERT INTO rental_items (name, code, category, size, colour, fee_cents, deposit_cents, days, notes, active, outlet_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id", [...vals, ctx.outlet.id]))!.id;
  }
  const file = fd.get("photo");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PHOTO) back(here, { err: "Saved, but that photo is larger than 4 MB. Choose a smaller one." });
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = sniff(bytes);
    if (!mime) back(here, { err: "Saved, but the photo must be a JPEG, PNG or WebP." });
    const row = await q1<any>("INSERT INTO files (business_id, mime, bytes, size) VALUES ($1,$2,$3,$4) RETURNING id", [ctx.business.id, mime, bytes, bytes.length]);
    await q("UPDATE rental_items SET image = $2 WHERE id = $1", [itemId, `/api/files/${row!.id}`]);
  }
  await audit(ctx, id ? "rental_item.updated" : "rental_item.created", name);
  back(here, { ok: `${name} saved.` });
}

export async function removeItemAction(fd: FormData) {
  const ctx = await portalCtx({ minRole: "manager" });
  const id = str(fd, "id", 60);
  const used = await q1("SELECT 1 FROM rentals WHERE item_id = $1 LIMIT 1", [id]);
  // A dress with history is retired, not deleted, so past rentals keep their record.
  if (used) await q("UPDATE rental_items SET active = false WHERE id = $1 AND outlet_id = $2", [id, ctx.outlet.id]);
  else await q("DELETE FROM rental_items WHERE id = $1 AND outlet_id = $2", [id, ctx.outlet.id]);
  back("/portal/dresses", { ok: used ? "Dress retired. Its past rentals are kept." : "Dress removed." });
}

export async function newRentalAction(fd: FormData) {
  const ctx = await portalCtx();
  const here = "/portal/rentals";
  const date = str(fd, "date", 10);
  const start = parseHhmm(str(fd, "time", 5));
  const service = await q1<any>("SELECT id FROM services WHERE outlet_id = $1 AND active AND kind = 'collection' ORDER BY sort LIMIT 1", [ctx.outlet.id]);
  if (!service) back(here, { err: "Add a collection appointment type first, in Services." });
  if (!isDate(date) || start == null) back(here, { err: "Choose the collection date and time." });
  const name = str(fd, "name", 80);
  if (name.length < 2) back(here, { err: "Enter the customer's name." });
  try {
    const made = await createRental({
      outlet: ctx.outlet,
      business: ctx.business,
      itemId: str(fd, "item", 60),
      serviceId: service!.id,
      date,
      startMin: start!,
      returnDate: str(fd, "return", 10) || undefined,
      customer: { name, phone: normPhone(str(fd, "phone", 30)), email: str(fd, "email", 160).toLowerCase() },
      source: "counter",
      notes: str(fd, "notes", 200),
    });
    await sendBookingConfirmation(made.booking.id).catch(() => {});
    await audit(ctx, "rental.created", `${made.item.name}, ${date} to ${made.rental.return_date}, ${made.booking.code}`);
  } catch (e) {
    if (e instanceof RentalError) back(here, { err: e.code === "ITEM_BUSY" ? "That dress is already out or reserved on those dates." : e.code === "DATES" ? "The return date must be after the collection date, within 30 days." : "Choose a dress." });
    if (e instanceof BookingError) back(here, { err: e.code === "SLOT_TAKEN" ? "The collection counter is taken at that time. Pick another time." : e.code === "CLOSED" ? "The outlet is closed at that time." : e.code === "PAST" ? "That time has already passed." : "That collection time cannot be booked." });
    throw e;
  }
  back(here, { ok: "Rental reserved. The collection appointment is on the calendar." });
}

export async function rentalStepAction(fd: FormData) {
  const ctx = await portalCtx();
  const id = str(fd, "id", 60);
  const step = str(fd, "step", 10);
  const r = step === "collect" ? await collectRental(id, ctx.outlet.id) : step === "return" ? await returnRental(id, ctx.outlet.id, str(fd, "keep") === "1", str(fd, "note", 200)) : step === "cancel" ? await cancelRental(id, ctx.outlet.id) : null;
  if (!r) back("/portal/rentals", { err: "That rental has already moved on. Refresh and check its status." });
  await audit(ctx, `rental.${step}`, id);
  back("/portal/rentals", { ok: step === "collect" ? "Marked as collected. The dress is out." : step === "return" ? (str(fd, "keep") === "1" ? "Returned. The deposit is recorded as kept." : "Returned. Give the deposit back to the customer.") : "Rental cancelled and the dress is free again." });
}
