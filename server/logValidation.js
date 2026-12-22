/*
  logValidation.js — turns one client log entry (see js/core/researchLog.js's LOG FORMAT
  comment) into a row for the research_log table, or null if the entry is not well-formed.
  Pure functions, no DB and no Express: easy to unit-test and reused by server.js.
*/

export const ALLOWED_TYPES = [
  "session_start", "session_end", "new_scenario", "concept_change", "interest_change",
  "step_nav", "answer", "reanswer", "hint", "reveal", "skip", "autofill",
  "helper_open", "helper_close",
];

// Column order for the INSERT (must match server/schema.sql, minus id/extra/received_at).
export const COLUMNS = [
  "seq", "time", "session_id", "class_code", "student_code", "dev", "scenario",
  "concept", "interest", "variant", "step", "type", "item", "answer", "correct",
  "attempt", "hints_used", "time_on_item_ms", "time_on_step_ms", "extra",
];

const CODE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_STRING = 200;
const MAX_ANSWER = 2000;

function str(value, maxLen = MAX_STRING) {
  return typeof value === "string" && value.length > 0 && value.length <= maxLen ? value : null;
}
function int(value) {
  return Number.isInteger(value) && Math.abs(value) < 1e9 ? value : null;
}
function bool(value) {
  return typeof value === "boolean" ? value : false;
}

// Fields handled explicitly below; everything else on the entry goes into "extra".
const CAMEL_HANDLED = new Set([
  "seq", "time", "sessionId", "classCode", "studentCode", "dev", "scenario",
  "concept", "interest", "variant", "step", "type", "item", "answer", "correct",
  "attempt", "hintsUsed", "timeOnItemMs", "timeOnStepMs",
]);

export function validateLogEntry(entry) {
  if (!entry || typeof entry !== "object") return null;

  const type = str(entry.type, 32);
  if (!type || !ALLOWED_TYPES.includes(type)) return null;

  const sessionId = str(entry.sessionId, 64);
  if (!sessionId || !CODE.test(sessionId)) return null;

  const time = typeof entry.time === "string" ? entry.time : null;
  if (!time || Number.isNaN(Date.parse(time))) return null;

  const classCode = entry.classCode == null ? null : str(entry.classCode, 32);
  const studentCode = entry.studentCode == null ? null : str(entry.studentCode, 32);
  if ((entry.classCode != null && (classCode === null || !CODE.test(classCode))) ||
      (entry.studentCode != null && (studentCode === null || !CODE.test(studentCode)))) return null;

  const INT_FIELDS = ["seq", "scenario", "attempt", "hintsUsed", "timeOnItemMs", "timeOnStepMs"];
  for (const field of INT_FIELDS) if (entry[field] != null && int(entry[field]) === null) return null;

  const STR_FIELDS = ["concept", "interest", "variant", "step", "item"];
  for (const field of STR_FIELDS) if (entry[field] != null && str(entry[field]) === null) return null;

  if (entry.correct != null && typeof entry.correct !== "boolean") return null;

  const extra = {};
  for (const [key, value] of Object.entries(entry)) {
    if (!CAMEL_HANDLED.has(key) && value !== undefined) extra[key] = value;
  }

  return {
    seq: entry.seq == null ? null : int(entry.seq),
    time: new Date(time).toISOString(),
    session_id: sessionId,
    class_code: classCode,
    student_code: studentCode,
    dev: bool(entry.dev),
    scenario: entry.scenario == null ? null : int(entry.scenario),
    concept: entry.concept == null ? null : str(entry.concept),
    interest: entry.interest == null ? null : str(entry.interest),
    variant: entry.variant == null ? null : str(entry.variant),
    step: entry.step == null ? null : str(entry.step),
    type,
    item: entry.item == null ? null : str(entry.item),
    answer: entry.answer == null ? null : String(entry.answer).slice(0, MAX_ANSWER),
    correct: typeof entry.correct === "boolean" ? entry.correct : null,
    attempt: entry.attempt == null ? null : int(entry.attempt),
    hints_used: entry.hintsUsed == null ? null : int(entry.hintsUsed),
    time_on_item_ms: entry.timeOnItemMs == null ? null : int(entry.timeOnItemMs),
    time_on_step_ms: entry.timeOnStepMs == null ? null : int(entry.timeOnStepMs),
    extra,
  };
}

export function validateBatch(entries, maxBatch = 500) {
  if (!Array.isArray(entries) || entries.length > maxBatch) return null;
  const rows = [];
  let rejected = 0;
  for (const entry of entries) {
    const row = validateLogEntry(entry);
    if (row) rows.push(row);
    else rejected++;
  }
  return { rows, rejected };
}
