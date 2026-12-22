/*
  db.js — the one place that reads DATABASE_URL and makes a Postgres pool.

  SECURITY: never log, print, or include `pool.options` / DATABASE_URL in any response,
  console.log, or thrown error message. pg's own connection errors are passed through
  message-only (they don't include the connection string), which is fine to log.
*/
import pg from "pg";
import "dotenv/config";

const { Pool } = pg;

let pool = null;

// Lazily created so files that only need the schema (db:setup) don't need a live DB
// at import time, and so a missing DATABASE_URL fails with a clear error, not silently.
export function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env)");
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  }
  return pool;
}
