import { NextResponse } from "next/server";
import { ensureBookingsTable, getPool } from "@/lib/db/postgres";

export async function GET() {
  const db = getPool();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 500 });
  }
  await ensureBookingsTable(db);
  const res = await db.query(
    `SELECT id, venue_slug AS "venueSlug", venue_name AS "venueName", customer_name AS "customerName",
            customer_phone AS "customerPhone", slot, status, deposit_myr::float AS "depositMyr", created_at AS "createdAt"
     FROM app_bookings ORDER BY created_at DESC`
  );
  return NextResponse.json({ ok: true, bookings: res.rows, storage: "postgresql" });
}

export async function POST(request: Request) {
  const db = getPool();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 500 });
  }
  await ensureBookingsTable(db);
  const body = (await request.json()) as {
    venueSlug?: string;
    venueName?: string;
    customerName?: string;
    customerPhone?: string;
    slot?: string;
    depositMyr?: number;
  };
  if (!body.venueName || !body.slot) {
    return NextResponse.json({ error: "venueName and slot required" }, { status: 400 });
  }
  const id = `BKL-${Math.floor(1000 + Math.random() * 9000)}`;
  const res = await db.query(
    `INSERT INTO app_bookings (id, venue_slug, venue_name, customer_name, customer_phone, slot, status, deposit_myr)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)
     RETURNING id, venue_slug AS "venueSlug", venue_name AS "venueName", customer_name AS "customerName",
               customer_phone AS "customerPhone", slot, status, deposit_myr::float AS "depositMyr", created_at AS "createdAt"`,
    [
      id,
      body.venueSlug ?? "arena-futsal-cheras",
      body.venueName,
      body.customerName ?? "Walk-in / Online",
      body.customerPhone ?? "",
      body.slot,
      body.depositMyr ?? 30,
    ]
  );
  return NextResponse.json({ ok: true, booking: res.rows[0] }, { status: 201 });
}

export async function PATCH(request: Request) {
  const db = getPool();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 500 });
  }
  await ensureBookingsTable(db);
  const { id, status } = (await request.json()) as { id?: string; status?: string };
  if (!id || !status) {
    return NextResponse.json({ error: "id and status required" }, { status: 400 });
  }
  const res = await db.query(
    `UPDATE app_bookings SET status = $1 WHERE id = $2
     RETURNING id, venue_slug AS "venueSlug", venue_name AS "venueName", customer_name AS "customerName",
               customer_phone AS "customerPhone", slot, status, deposit_myr::float AS "depositMyr", created_at AS "createdAt"`,
    [status, id]
  );
  if (res.rowCount === 0) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, booking: res.rows[0] });
}

export async function DELETE(request: Request) {
  const db = getPool();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 500 });
  }
  await ensureBookingsTable(db);
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const res = await db.query("DELETE FROM app_bookings WHERE id = $1", [id]);
  if (res.rowCount === 0) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
