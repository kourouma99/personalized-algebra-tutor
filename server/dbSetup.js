/*
  dbSetup.js — `npm run db:setup`. Creates the research_log table (schema.sql) if it
  doesn't exist yet. Safe to re-run.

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
    console.log("research_log table is ready.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("db:setup failed:", err.message);
  process.exit(1);
});
