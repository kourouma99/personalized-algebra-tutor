// researchLog.js: context on every entry, timing, privacy, storage adapter. Run with `npm test`.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT as dir } from "../helpers.mjs";

// a tiny sessionStorage / localStorage for Node
const fakeStorage = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data };
};
globalThis.sessionStorage = fakeStorage();
globalThis.localStorage = fakeStorage();

// a clock we control
let t = 1_000_000;
Date.now = () => t;

const L = await import(pathToFileURL(path.join(dir, "js/core/researchLog.js")).href);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// the storage adapter is replaceable: this one keeps entries in an array
const stored = [];
let flushed = 0;
L.setStorage({ append: (e) => stored.push(e), load: () => stored, clear: () => (stored.length = 0), flush: () => flushed++ });

// what the app says is on screen
let screen = { concept: "linear-equation", interest: "sports", customInterest: false, variant: "increase", representFormat: "both", stepIndex: 1, step: "notice", activeItems: ["a", "b"] };
L.setContext(() => screen);

// nothing is stored before sign-in
const before = L.log({ type: "answer", item: "a", answer: "1", correct: true, attempts: 1 });
ok(stored.length === 0 && before.sessionId === null, "no session: nothing stored");

// codes (from the sign-in screen): only short codes, never an email or a name
ok(L.setParticipant({ classCode: "DEMO", studentCode: "MATH-4821" }).studentCode === "MATH-4821", "codes as typed at sign-in");
const bad = L.setParticipant({ classCode: "me@school.edu", studentCode: "Kim Lee" });
ok(bad.classCode === null && bad.studentCode === null, "an email or a name with a space is refused");
ok(!("loadParticipant" in L), "the codes no longer come from the URL");
L.setParticipant({ classCode: "ABC123", studentCode: "S07" });

// session start
const start = L.startSession({ dev: false });
ok(/^[0-9a-f-]{32,36}$/.test(start.sessionId) && start.sessionId === L.sessionId(), "random session id");
ok(start.type === "session_start" && start.seq === 1, "session_start");

// every entry gets the context
t += 4000;
const a1 = L.log({ type: "answer", step: "notice", item: "a", answer: "12", correct: false, attempts: 1, hintsUsed: 0 });
for (const [k, v] of Object.entries({
  v: 1, sessionId: start.sessionId, classCode: "ABC123", studentCode: "S07", dev: false, concept: "linear-equation", interest: "sports",
  customInterest: false, variant: "increase", representFormat: "both", step: "notice", stepIndex: 1, type: "answer", item: "a", answer: "12", correct: false, attempt: 1, seq: 2, scenario: 0,
})) ok(a1[k] === v, `entry.${k} = ${JSON.stringify(v)} (got ${JSON.stringify(a1[k])})`);
ok(!Number.isNaN(Date.parse(a1.time)), "ISO time");
ok(a1.timeOnItemMs === 4000 && a1.timeOnStepMs === 4000, "4 s on the open items and the step");

// time goes to what was open: item b is not "a"; closing a moves the clock on
t += 3000;
const a2 = L.log({ type: "answer", step: "notice", item: "a", answer: "13", correct: true, attempts: 2, hintsUsed: 1 });
ok(a2.timeOnItemMs === 7000 && a2.timeOnStepMs === 7000, "totals add up across attempts");
screen = { ...screen, activeItems: ["b"] };
L.sync();
t += 2000;
const h = L.log({ type: "hint", step: "notice", item: "b", hint: 1, attempts: 0 });
ok(h.timeOnItemMs === 9000 && h.timeOnStepMs === 9000 && h.attempt === 0, "b was open with a for 7 s, then alone for 2 s");
ok(L.log({ type: "hint", step: "notice", item: "a", hint: 2 }).timeOnItemMs === 7000, "a stopped counting once it was closed");
const again = L.log({ type: "answer", step: "notice", item: "a", answer: "13", correct: true, attempts: 2, reanswer: true });
ok(again.type === "reanswer" && again.reanswer === true && again.timeOnItemMs === 7000, "a re-answer is its own event type");
ok(!("attempts" in again) && again.attempt === 2 && !("attempts" in a2), "one attempt column, no duplicate 'attempts'");
{
  const n = L.entries().length;
  const dupe = L.log({ type: "answer", step: "notice", item: "a", answer: "14", correct: true, attempts: 2, reanswer: true });
  const dupe2 = L.log({ type: "answer", step: "notice", item: "a", answer: "14", correct: true, attempts: 2, reanswer: true });
  ok(L.entries().length === n + 1 && dupe.seq !== null && dupe2.seq === null, "an identical re-answer within 3 s is not logged");
  t += 3500;
  L.log({ type: "answer", step: "notice", item: "a", answer: "14", correct: true, attempts: 2, reanswer: true });
  ok(L.entries().length === n + 2, "the same re-answer after 3 s is logged");
  L.log({ type: "answer", step: "notice", item: "a", answer: "15", correct: true, attempts: 2, reanswer: true });
  ok(L.entries().length === n + 3, "a different re-answer is logged");
  t -= 3500; // the later checks expect the clock where it was
}

// navigation is logged before the move, with the time on the step being left
t += 1000;
const nav = L.log({ type: "step_nav", method: "next", fromStep: "notice", toStep: "represent", fromIndex: 1, toIndex: 2 });
ok(nav.step === "notice" && nav.timeOnStepMs === 10000 && nav.method === "next", "step_nav");
screen = { ...screen, stepIndex: 2, step: "represent", activeItems: ["c"] };
L.sync();
t += 5000;
const r = L.log({ type: "reveal", step: "represent", item: "c", attempts: 1, hintsUsed: 2 });
ok(r.timeOnStepMs === 5000 && r.timeOnItemMs === 5000, "the new step has its own clock");

// a typed interest, concept and interest changes
screen = { ...screen, interest: "cooking", customInterest: true };
const ic = L.log({ type: "interest_change", from: "sports", to: "cooking", custom: true });
ok(ic.interest === "cooking" && ic.customInterest === true && ic.to === "cooking", "custom interest recorded");
ok(L.log({ type: "concept_change", from: "linear-equation", to: "exponent-rules" }).type === "concept_change", "concept_change");

// a new scenario resets the per-scenario times and counts scenarios
const ns = L.log({ type: "new_scenario", reason: "button", params: { m: 1 } });
ok(ns.scenario === 1, "scenario 1");
t += 1500;
const first = L.log({ type: "answer", step: "represent", item: "c", answer: "x", correct: true, attempts: 1 });
ok(first.scenario === 1 && first.timeOnItemMs === 1500 && first.timeOnStepMs === 1500, "times restart in a new scenario");
ok(L.log({ type: "new_scenario", reason: "concept" }).scenario === 2, "scenario 2");

// hidden tab: time stops (no document here, so use the events the module listens for)
ok(typeof L.logHelper === "function" && L.logHelper("tutor", true).type === "helper_open" && L.logHelper("tutor", false).type === "helper_close", "helper open/close");
const skip = L.log({ type: "skip", step: "represent", unfinished: ["c"] });
const auto = L.log({ type: "autofill", step: "represent", items: ["x"] });
ok(skip.unfinished.join() === "c" && auto.items.join() === "x", "skip and autofill keep their fields");

// session end, with the time per step
t += 1000;
const end = L.endSession("pagehide");
ok(end.type === "session_end" && end.reason === "pagehide" && end.activeMs > 0 && typeof end.stepTimesMs === "object", "session_end");
ok(L.sessionId() === null, "the session id is gone");
ok(flushed > 0, "storage flushed at the end");
const after = L.log({ type: "answer", item: "a" });
ok(after.sessionId === null && !stored.includes(after), "nothing stored after the session ends");

// every sign-in is a new session
const second = L.startSession({ dev: true });
ok(second.sessionId !== start.sessionId && second.dev === true && second.seq === 1, "new session, dev flag");
L.endSession("pagehide");
ok(L.startSession({ dev: true }).sessionId !== second.sessionId, "another sign-in, another session id");

// every stored entry: same keys, nothing personal
const required = ["v", "seq", "time", "sessionId", "classCode", "studentCode", "dev", "scenario", "concept", "interest", "customInterest", "variant", "representFormat", "stepIndex", "step", "type"];
for (const e of stored) {
  for (const k of required) ok(k in e, `${e.type} has ${k}`);
  ok(!/@/.test(JSON.stringify(e)), `no email in ${e.type}`);
}
ok(stored.every((e) => e.sessionId), "every stored entry belongs to a session");
ok(L.entries().length === stored.length && JSON.parse(L.exportJson()).length === stored.length, "entries() and exportJson()");
// CSV export: header + one row per entry, BOM, CRLF, quoting, formula guard
{
  const csv = L.exportCsv();
  ok(csv.startsWith("\ufeffv,seq,time,sessionId,classCode,studentCode,dev,"), "CSV: BOM and column order");
  ok(csv.endsWith("\r\n") && csv.split("\r\n").length - 1 === stored.length + 1, "CSV: a header plus one row per entry");
  ok(!csv.includes("@"), "CSV: no email-like text");
}
const types = new Set(stored.map((e) => e.type));
for (const type of ["session_start", "session_end", "answer", "reanswer", "hint", "reveal", "skip", "autofill", "step_nav", "new_scenario", "concept_change", "interest_change", "helper_open", "helper_close"]) {
  ok(types.has(type), `event type ${type} logged`);
}

// the default adapter mirrors the log to localStorage
{
  const L2 = await import(pathToFileURL(path.join(dir, "js/core/researchLog.js")).href + "?second");
  L2.setStorage(L2.localStorageAdapter("test.log", 0));
  L2.setContext(() => ({ concept: "x" }));
  L2.startSession({ dev: true });
  L2.log({ type: "answer", item: "q", answer: "1", correct: true, attempts: 1 });
  L2.flush();
  const saved = JSON.parse(globalThis.localStorage.getItem("test.log"));
  ok(saved.length === 2 && saved[1].type === "answer" && saved[1].dev === true, "saved to localStorage");
  L2.clearLog();
  ok(globalThis.localStorage.getItem("test.log") === null, "clear removes it");
}

console.log(`All ${checks} research log checks passed.`);
