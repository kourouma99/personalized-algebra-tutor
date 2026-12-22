// authClient logic. Run with `npm test` (or node tests/logic/authClient.test.mjs).
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { signIn, looksLikeStudentCode, normalizeClassCode, normalizeStudentCode } = await load("js/authClient.js");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// The demo class code, case- and whitespace-insensitive
for (const c of ["DEMO", "demo", " Demo ", "dEmO"]) {
  ok(normalizeClassCode(c) === "DEMO", `normalizes to DEMO: "${c}"`);
}
ok(!["NOPE", "", "DEMO1"].some((c) => normalizeClassCode(c) === "DEMO"), "only DEMO normalizes to DEMO");

// Student codes: letters, a dash, digits (e.g. MATH-4821), spaces/case don't matter
for (const s of ["MATH-4821", "math-4821", " MATH - 4821 ", "AB-123", "ABCDEFGHIJ-123456"]) {
  ok(looksLikeStudentCode(s), `looks like a code: "${s}"`);
}
for (const s of ["MATH4821", "MATH-", "-4821", "MATH-48A1", "", "TOOLONGNAME-123"]) {
  ok(!looksLikeStudentCode(s), `not a code: "${s}"`);
}

// signIn(): only the demo class code + a well-formed student code succeed
ok(signIn("DEMO", "MATH-4821").ok === true, "valid codes sign in");
ok(signIn("demo", "math-4821").ok === true, "case-insensitive");
const badClass = signIn("NOPE", "MATH-4821");
ok(badClass.ok === false && badClass.reason === "class", "bad class code rejected, reason named");
const badStudent = signIn("DEMO", "nope");
ok(badStudent.ok === false && badStudent.reason === "student", "bad student code rejected, reason named");

// A successful session carries the normalized codes, nothing else
const { session } = signIn(" demo ", " math - 4821 ");
ok(session.classCode === "DEMO" && session.studentCode === "MATH-4821", "session carries normalized codes");
ok(Object.keys(session).sort().join() === "classCode,studentCode", "no extra fields (no email, name, or password)");

ok(signIn("teacher", "tch-1234").session.teacher === true, "the TEACHER class code marks a teacher session");
ok(!("teacher" in signIn("demo", "math-4821").session), "students are never teachers");
ok(signIn("teacher", "bad").reason === "student", "a teacher still needs a valid code shape");

console.log(`\nAll ${checks} authClient checks passed.`);
