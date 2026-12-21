import { Pool, type QueryResultRow } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { SCHEMA_SQL } from "./schema-sql";

// Single shared pool per server instance (and across hot reloads in development).
const globalForPg = globalThis as unknown as { pgPool?: Pool };
const onVercel = Boolean(process.env.VERCEL);

/**
 * On Vercel many short-lived instances run at once, so each one keeps very few
 * connections and, for Supabase, goes through the transaction pooler (port 6543),
 * which is built for serverless. Locally and for migrations the URL is used as is.
 */
function connectionUrl(raw: string) {
  if (!onVercel) return raw;
  try {
    const u = new URL(raw);
    if (u.hostname.endsWith(".pooler.supabase.com") && u.port === "5432") {
      u.port = "6543";
      return u.toString();
    }
  } catch {
    /* leave unparseable URLs alone; pg will report them */
  }
  return raw;
}

function createPool() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local");
  }
  const isLocal = /localhost|127\.0\.0\.1/.test(raw);
  const pool = new Pool({
    connectionString: connectionUrl(raw),
    max: onVercel ? 3 : 10,
    idleTimeoutMillis: onVercel ? 5_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  // Lets Vercel close idle connections before an instance is suspended.
  if (onVercel) attachDatabasePool(pool);
  return pool;
}

export const pool: Pool = globalForPg.pgPool ?? createPool();
globalForPg.pgPool = pool;

/**
 * App tables are created/updated automatically the first time each server instance runs a query
 * (every statement is IF NOT EXISTS, so this is safe and quick). Better Auth's own tables come
 * from `npm run db:migrate`.
 */
const globalSchema = globalThis as unknown as { schemaReady?: Promise<void> };
function ensureSchema() {
  globalSchema.schemaReady ??= pool
    .query(SCHEMA_SQL)
    .then(() => undefined)
    .catch((e) => {
      console.error("Schema update failed (will retry on next request):", (e as Error).message);
      globalSchema.schemaReady = undefined;
    });
  return globalSchema.schemaReady;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureSchema();
  const res = await pool.query<T>(text, params);
  return res.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
