// server/logValidation.js: turning client log entries into research_log rows. Run with `npm test`.
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { validateLogEntry, validateBatch, sessionsOf, ALLOWED_TYPES, COLUMNS, EVENT_COLUMNS } = await load("server/logValidation.js");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const GOOD = { type: "answer", sessionId: "sess-1", time: "2026-01-01T00:00:00.000Z", classCode: "DEMO", studentCode: "TEST-1234", item: "a", answer: 5, correct: true, attempt: 1, hintsUsed: 0, timeOnItemMs: 1200, timeOnStepMs: 3400, step: "solve", concept: "linear-equation" };

// a well-formed entry maps every known field to its column, and leaves nothing unexpected in extra
{
  const row = validateLogEntry(GOOD);
  ok(row !== null, "a well-formed entry validates");
  ok(row.session_id === "sess-1" && row.type === "answer" && row.item === "a", "known fields map to snake_case columns");
  ok(row.answer === "5", "non-string answers are stringified");
  ok(Object.keys(row.extra).length === 0, "nothing unexpected left in extra for a fully-known entry");
  ok(COLUMNS.every((c) => c in row), "every declared column is present on the row");
}

// unknown fields (anything not in the common set) land in extra, not dropped
{
  const row = validateLogEntry({ ...GOOD, reason: "sign_out", stepIndex: 2 });
  ok(row.extra.reason === "sign_out" && row.extra.stepIndex === 2, "unknown fields are kept in extra");
}

// rejected: missing or disallowed type
ok(validateLogEntry({ ...GOOD, type: "drop-table" }) === null, "an unknown event type is rejected");
ok(validateLogEntry({ ...GOOD, type: undefined }) === null, "a missing type is rejected");
for (const type of ALLOWED_TYPES) ok(validateLogEntry({ ...GOOD, type }) !== null, `${type} is an allowed type`);

// rejected: missing/bad sessionId
ok(validateLogEntry({ ...GOOD, sessionId: undefined }) === null, "a missing sessionId is rejected");
ok(validateLogEntry({ ...GOOD, sessionId: "has spaces" }) === null, "a sessionId with spaces is rejected");
ok(validateLogEntry({ ...GOOD, sessionId: "a".repeat(100) }) === null, "an overlong sessionId is rejected");

// rejected: missing/bad time
ok(validateLogEntry({ ...GOOD, time: undefined }) === null, "a missing time is rejected");
ok(validateLogEntry({ ...GOOD, time: "not a date" }) === null, "an unparsable time is rejected");

// rejected: a class/student code that isn't a short code (the same rule as setParticipant in researchLog.js)
ok(validateLogEntry({ ...GOOD, classCode: "me@school.edu" }) === null, "an email as classCode is rejected");
ok(validateLogEntry({ ...GOOD, studentCode: "Kim Lee" }) === null, "a name with a space as studentCode is rejected");

// numeric fields must actually be integers
ok(validateLogEntry({ ...GOOD, attempt: "one" }) === null, "a non-integer attempt is rejected");
ok(validateLogEntry({ ...GOOD, hintsUsed: 1.5 }) === null, "a non-integer hintsUsed is rejected");

// not an object at all
ok(validateLogEntry(null) === null, "null is rejected");
ok(validateLogEntry("nope") === null, "a non-object is rejected");

// validateBatch: good entries kept, bad ones dropped (not the whole batch), count matches
{
  const { rows, rejected } = validateBatch([GOOD, { ...GOOD, type: "bogus" }, { ...GOOD, item: "b" }]);
  ok(rows.length === 2 && rejected === 1, "a batch keeps valid entries and counts the rejected one");
}
ok(validateBatch([1, 2, 3], 2) === null, "a batch over the max size is rejected outright");
ok(validateBatch("nope") === null, "a non-array batch is rejected");

// sessions table: one row per session, earliest and latest event times
{
  ok(!EVENT_COLUMNS.some((c) => ["class_code", "student_code", "dev"].includes(c)) && EVENT_COLUMNS.includes("session_id"), "events keep session_id, not the session's details");
  const t = (iso, extra) => validateLogEntry({ ...GOOD, time: iso, ...extra });
  const rows = [
    t("2026-01-01T00:00:05.000Z", { sessionId: "s1", classCode: undefined, studentCode: undefined }),
    t("2026-01-01T00:00:01.000Z", { sessionId: "s1" }),
    t("2026-01-01T00:00:09.000Z", { sessionId: "s1" }),
    t("2026-01-01T00:00:03.000Z", { sessionId: "s2", classCode: "OTHER", studentCode: "S-2", dev: true }),
  ];
  const sessions = sessionsOf(rows);
  ok(sessions.length === 2, "two sessions in the batch");
  const s1 = sessions.find((x) => x.session_id === "s1");
  ok(s1.started_at === "2026-01-01T00:00:01.000Z" && s1.ended_at === "2026-01-01T00:00:09.000Z", "started_at is the earliest event, ended_at the latest");
  ok(s1.class_code === "DEMO" && s1.student_code === "TEST-1234", "codes are filled in from any event that has them");
  const s2 = sessions.find((x) => x.session_id === "s2");
  ok(s2.dev === true && s2.class_code === "OTHER" && s2.started_at === s2.ended_at, "a one-event session");
  ok(sessionsOf([]).length === 0, "no rows, no sessions");
}

console.log(`\nAll ${checks} log-validation checks passed.`);
