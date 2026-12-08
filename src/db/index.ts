import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  pool: Pool | undefined;
};

const connectionString =
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL ??
  "postgresql://abdallh@localhost:5432/riwaq";

const needsSsl =
  connectionString.includes("sslmode=require") ||
  connectionString.includes(".neon.tech") ||
  connectionString.includes(".supabase.co");

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    max: process.env.VERCEL ? 5 : 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema });
export { pool };
