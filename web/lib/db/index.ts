import { MIGRATIONS } from "./migrations";

export type Row = Record<string, any>;

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

interface Driver extends Queryable {
  exec(sql: string): Promise<void>;
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

type Globals = { __bklDriver?: Promise<Driver> };
const g = globalThis as unknown as Globals;

async function pgDriver(url: string): Promise<Driver> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 10 });
  return {
    async query(sql, params) {
      const res = await pool.query(sql, params as any[]);
      return res.rows as any[];
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({
          async query(sql, params) {
            const res = await client.query(sql, params as any[]);
            return res.rows as any[];
          },
        });
        await client.query("COMMIT");
        return out;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

// Embedded Postgres for local development and tests only. Never used in production.
async function embeddedDriver(): Promise<Driver> {
  const mod = "@electric-sql/pglite";
  const { PGlite } = await import(/* webpackIgnore: true */ mod);
  const dir = process.env.PGLITE_DIR;
  const db = dir ? new PGlite(dir) : new PGlite();
  return {
    async query(sql, params) {
      const res = await db.query(sql, params as any[]);
      return res.rows as any[];
    },
    async exec(sql) {
      await db.exec(sql);
    },
    async tx(fn) {
      return db.transaction(async (t: any) =>
        fn({
          async query(sql, params) {
            const res = await t.query(sql, params as any[]);
            return res.rows as any[];
          },
        })
      );
    },
  };
}

async function migrate(d: Driver) {
  await d.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  );
  const done = new Set((await d.query<{ id: string }>("SELECT id FROM schema_migrations")).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await d.exec(`BEGIN; ${m.sql}; INSERT INTO schema_migrations (id) VALUES ('${m.id}') ON CONFLICT DO NOTHING; COMMIT;`);
  }
}

async function init(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("DATABASE_URL is not configured");
  }
  const d = url ? await pgDriver(url) : await embeddedDriver();
  await migrate(d);
  return d;
}

function driver(): Promise<Driver> {
  if (!g.__bklDriver) {
    g.__bklDriver = init().catch((err) => {
      g.__bklDriver = undefined;
      throw err;
    });
  }
  return g.__bklDriver;
}

export async function q<T = Row>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await driver()).query<T>(sql, params);
}

export async function q1<T = Row>(sql: string, params?: unknown[]): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
  return (await driver()).tx(fn);
}

/** Test helper: drop the cached connection so a fresh embedded database is created. */
export function resetDbForTests() {
  g.__bklDriver = undefined;
}
