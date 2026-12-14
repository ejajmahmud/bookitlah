import { Pool } from "pg";

let pool: Pool | null = null;
let initialized = false;

export function getPool(): Pool | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!pool) {
    pool = new Pool({ connectionString: url });
  }
  return pool;
}

export async function ensureBookingsTable(db: Pool) {
  if (initialized) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_bookings (
      id TEXT PRIMARY KEY,
      venue_slug TEXT NOT NULL,
      venue_name TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      deposit_myr NUMERIC(10,2) NOT NULL DEFAULT 30,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const countRes = await db.query("SELECT COUNT(*)::int AS c FROM app_bookings");
  if (countRes.rows[0]?.c === 0) {
    await db.query(
      `INSERT INTO app_bookings (id, venue_slug, venue_name, customer_name, customer_phone, slot, status, deposit_myr)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      ["BKL-1001", "arena-futsal-cheras", "Arena Futsal Cheras", "Amirul Hakim", "+60123456789", "20:00", "confirmed", 30]
    );
  }
  initialized = true;
}
