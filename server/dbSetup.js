/*
  dbSetup.js — `npm run db:setup`. Creates the sessions and events tables (schema.sql) if
  they don't exist yet, and drops the old research_log table. Safe to re-run.

  SECURITY: never log DATABASE_URL or any pg connection object, here or on error.
*/
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool } from "./db.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const sql = await readFile(path.join(HERE, "schema.sql"), "utf8");
  const pool = getPool();
  try {
    await pool.query(sql);
    console.log("sessions and events tables are ready.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("db:setup failed:", err.message);
  process.exit(1);
});
