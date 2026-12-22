/*
  server.js — serves the page AND the AI route.
  The API key will live here later (never in browser code).
*/
import "dotenv/config"; // loads .env into process.env (never logged or sent to the browser)
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool } from "./db.js";
import { COLUMNS, validateBatch } from "./logValidation.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3000;
const MAX_BATCH = 500;

if (!process.env.DATABASE_URL) console.warn("DATABASE_URL is not set; database features are disabled.");

const app = express();
app.use(express.json()); // lets us read JSON sent by the browser

// Serve ONLY the frontend files. Never the whole folder, so server code and the future .env stay private.
app.get("/", (req, res) => res.sendFile(path.join(ROOT, "index.html")));
app.use("/css", express.static(path.join(ROOT, "css")));
app.use("/js", express.static(path.join(ROOT, "js")));

// The AI route: fake answer for now
app.post("/api/scenario", (req, res) => {
  const { concept, interest, variant } = req.body;
  res.json({ concept, interest, variant, message: "fake for now" });
});

// A batch of research-log entries from js/core/researchLog.js (see server/logValidation.js
// for what makes an entry valid). Bad entries are dropped, not rejected as a whole batch,
// so one malformed event doesn't lose the rest of the batch.
app.post("/api/log", async (req, res) => {
  const entries = req.body?.entries;
  if (!Array.isArray(entries)) return res.status(400).json({ error: "entries must be an array" });
  if (entries.length > MAX_BATCH) return res.status(400).json({ error: `at most ${MAX_BATCH} entries per batch` });

  const { rows, rejected } = validateBatch(entries, MAX_BATCH);
  if (rows.length === 0) return res.json({ inserted: 0, rejected });

  const values = [];
  const placeholders = rows.map((row, i) => {
    const base = i * COLUMNS.length;
    for (const col of COLUMNS) values.push(col === "extra" ? JSON.stringify(row[col]) : row[col]);
    return `(${COLUMNS.map((_, j) => `$${base + j + 1}`).join(", ")})`;
  });
  const sql = `INSERT INTO research_log (${COLUMNS.join(", ")}) VALUES ${placeholders.join(", ")}`;

  try {
    await getPool().query(sql, values);
    res.json({ inserted: rows.length, rejected });
  } catch (err) {
    console.error("POST /api/log: insert failed:", err.message); // err.message only, never the connection string
    res.status(500).json({ error: "log insert failed" });
  }
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));