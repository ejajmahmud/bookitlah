import { NextResponse } from "next/server";

interface BookingRecord {
  id: string;
  venueSlug: string;
  venueName: string;
  customerName: string;
  customerPhone: string;
  slot: string;
  status: "pending" | "confirmed" | "cancelled";
  depositMyr: number;
  createdAt: string;
}

const bookings: BookingRecord[] = [
  {
    id: "BKL-1001",
    venueSlug: "arena-futsal-cheras",
    venueName: "Arena Futsal Cheras",
    customerName: "Amirul Hakim",
    customerPhone: "+60123456789",
    slot: "20:00",
    status: "confirmed",
    depositMyr: 30,
    createdAt: new Date().toISOString(),
  },
];

export async function GET() {
  return NextResponse.json({ ok: true, bookings });
}

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<BookingRecord>;
  if (!body.venueName || !body.slot) {
    return NextResponse.json({ error: "venueName and slot required" }, { status: 400 });
  }
  const record: BookingRecord = {
    id: `BKL-${1000 + bookings.length + 1}`,
    venueSlug: body.venueSlug ?? "arena-futsal-cheras",
    venueName: body.venueName,
    customerName: body.customerName ?? "Walk-in / Online",
    customerPhone: body.customerPhone ?? "",
    slot: body.slot,
    status: "pending",
    depositMyr: body.depositMyr ?? 30,
    createdAt: new Date().toISOString(),
  };
  bookings.unshift(record);
  return NextResponse.json({ ok: true, booking: record }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { id, status } = (await request.json()) as { id?: string; status?: BookingRecord["status"] };
  const target = bookings.find((b) => b.id === id);
  if (!target || !status) {
    return NextResponse.json({ error: "Booking not found or invalid status" }, { status: 404 });
  }
  target.status = status;
  return NextResponse.json({ ok: true, booking: target });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const idx = bookings.findIndex((b) => b.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  bookings.splice(idx, 1);
  return NextResponse.json({ ok: true });
}
