// The research log through the real page (jsdom). node tests/page/researchLog.page.mjs [normal|dev]
// "normal": sign in, use the app, sign out. "dev": ?dev=1 marks every entry dev: true.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

import { ROOT as dir } from "../helpers.mjs";
const dev = process.argv[2] === "dev";
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const query = dev ? "?dev=1" : "?class=ABC123&student=S07"; // codes in the URL are ignored: they come from the sign-in screen
const dom = new JSDOM(html, { url: `http://localhost:3000/${query}`, pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.scrollIntoView = () => {};
globalThis.katex = { render: (latex, el) => { el.textContent = latex; } };
const element = () => ({ on() {}, setAttribute() {} });
window.JXG = { JSXGraph: { initBoard: () => ({ create: element }), freeBoard() {} } };
globalThis.JXG = window.JXG;
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };

const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await load("js/main.js");
await sleep(30);
const { state } = await load("js/state.js");
const research = await load("js/core/researchLog.js");

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const nav = (label) => $$("#flow .flow-nav button").find((b) => b.textContent === label);
const help = (label) => $$("#flow .flow-help button").find((b) => b.textContent === label);
const log = () => research.entries();
const hidden = (id) => document.getElementById(id).hidden;

// nothing is logged on the sign-in screen
assert.equal(log().length, 0, "nothing logged before sign-in");
assert.ok(research.sessionId() === null, "no session yet");
const form = $(".signin-form");
form.querySelector('[aria-label="Class code"]').value = "demo";
form.querySelector('[aria-label="Student code"]').value = "math-4821";
form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await sleep(700); // the mascot's happy pause, then the app starts

// ---- the session ----
const first = log()[0];
assert.equal(first.type, "session_start", "the log starts with the session");
assert.equal(log()[1].type, "new_scenario", "then the first scenario");
assert.equal(log()[1].reason, "initial");
const sessionId = first.sessionId;
assert.ok(sessionId && sessionId.length >= 32, "random session id");
assert.equal(first.classCode, "DEMO", "the class code from the sign-in screen (normalized)");
assert.equal(first.studentCode, "MATH-4821", "the student code from the sign-in screen (normalized)");
assert.equal(first.dev, dev);

// ---- use the app ----
const step0 = state.flowRun.steps[0].items[0];
assert.equal(step0.type, "choice", "the first item is multiple choice");
const options = () => $$("#flow .flow-choices button");
const wrong = step0.options.findIndex((o) => !step0.check(o.key));
const right = step0.options.findIndex((o) => step0.check(o.key));
help("Need a hint?")?.click();
await sleep(15);
options()[wrong].click();
await sleep(15);
options()[right].click();
await sleep(15);
nav("Next").click();
nav("Back").click();
$$("#step-sequence .step-link")[0]?.click(); // (only a link in dev mode, or for visited steps)
const interestButtons = $$("#interest-picker .interest-buttons button");
interestButtons[2].click();
document.querySelector("#interest-picker input").value = "cooking";
$$("#interest-picker button").find((b) => b.textContent === "Go").click();
$$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").click();
document.getElementById("new-scenario-btn").click();
await sleep(20);

const entries = log();
const of = (type) => entries.filter((e) => e.type === type);
const afterStart = entries.slice(1);

// every entry has the same context
for (const e of entries) {
  assert.equal(e.sessionId, sessionId, "one session");
  assert.equal(e.classCode, "DEMO");
  assert.equal(e.studentCode, "MATH-4821");
  assert.equal(e.dev, dev, "dev flag");
  assert.ok(e.time && e.concept !== undefined && "interest" in e && "variant" in e && "representFormat" in e && "step" in e, `context on ${e.type}`);
}
assert.deepEqual(entries.map((e) => e.seq), entries.map((_, i) => i + 1), "numbered 1, 2, 3 ...");

// answers
const answers = of("answer").filter((e) => e.item === step0.id);
assert.deepEqual(answers.map((e) => [e.correct, e.attempt]), [[false, 1], [true, 2]], "wrong then right, with the attempt number");
assert.ok(answers.every((e) => e.step === "explore" && e.concept === "linear-equation" && e.interest && e.variant), "answer entries carry step, concept, interest, variant");
assert.ok(answers.every((e) => Number.isFinite(e.timeOnItemMs) && Number.isFinite(e.timeOnStepMs)), "times on item and step");
assert.ok(of("hint").some((e) => e.item === step0.id && e.hint === 1), "hint");

// navigation
const navs = of("step_nav");
assert.deepEqual(navs.slice(0, 2).map((e) => [e.method, e.fromStep, e.toStep]), [["next", "explore", "notice"], ["back", "notice", "explore"]], "next and back");
assert.ok(Number.isFinite(navs[0].timeOnStepMs), "time on the step left");

// interests (including a typed one), concept, new scenarios
const changes = of("interest_change");
assert.ok(changes.some((e) => e.custom === false && e.to === "gaming") && changes.some((e) => e.custom === true && e.to === "cooking"), "interest changes");
const typed = entries.find((e) => e.type === "new_scenario" && e.interest === "cooking");
assert.ok(typed && typed.customInterest === true, "a typed interest is recorded on the entries that follow");
assert.deepEqual(of("concept_change").map((e) => [e.from, e.to]), [["linear-equation", "exponent-rules"]], "concept change");
const reasons = of("new_scenario").map((e) => e.reason);
assert.deepEqual(reasons.slice(-3), ["interest", "concept", "button"], `new scenario reasons: ${reasons}`);
assert.deepEqual(of("new_scenario").map((e) => e.scenario), of("new_scenario").map((_, i) => i + 1), "scenarios counted");
assert.equal(entries.at(-1).concept, "exponent-rules");

// the whole log holds no name and no email
const text = JSON.stringify(entries);
assert.ok(!/@/.test(text), "no email in the log");
assert.ok(afterStart.length > 10, "plenty of events");


// it is saved to localStorage too
research.flush();
const saved = JSON.parse(window.localStorage.getItem("tutor.research.log"));
assert.equal(saved.length, entries.length, "saved to localStorage");

// the formula helper: opens and closes are logged through logHelper()
$("#formula-helper-btn").click();
$("#formula-helper-btn").click();
await sleep(15);
assert.deepEqual(log().filter((e) => e.type.startsWith("helper_")).slice(-2).map((e) => [e.type, e.helper]), [["helper_open", "formula"], ["helper_close", "formula"]], "formula helper open and close");

// Sign out: ends the session and returns to the sign-in screen; the next student starts fresh
assert.ok(!$("#user-bar").hidden && $("#user-bar").textContent.includes("MATH-4821"), "signed-in bar in the header");
$("#sign-out-btn").click();
const signedOut = log().at(-1);
assert.equal(signedOut.type, "session_end");
assert.equal(signedOut.reason, "sign_out");
assert.equal(signedOut.sessionId, sessionId);
assert.ok(research.sessionId() === null && state.session === null, "no session after signing out");
assert.ok(!hidden("sign-in-screen") && document.getElementById("app").hidden && $("#user-bar").hidden, "back on the sign-in screen");
assert.ok(document.activeElement === $('[aria-label="Class code"]'), "cursor in the class code box");
const before = log().length;
$('[aria-label="Class code"]').value = "DEMO";
$('[aria-label="Student code"]').value = "MATH-9999";
$(".signin-form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
await sleep(700);
const again = log().slice(before);
assert.equal(again[0].type, "session_start");
assert.notEqual(again[0].sessionId, sessionId, "a new student, a new session id");
assert.equal(again[0].studentCode, "MATH-9999");
assert.equal(again[1].type, "new_scenario", "a fresh scenario");
assert.ok(!document.getElementById("app").hidden && state.concept.id === "linear-equation" && state.step === 0, "the app starts over");
assert.equal(state.responses.every((r) => r.sessionId === again[0].sessionId), true, "this session's events only");
const scenariosBefore = log().filter((e) => e.type === "new_scenario").length;
document.getElementById("new-scenario-btn").click();
assert.equal(log().filter((e) => e.type === "new_scenario").length, scenariosBefore + 1, "buttons are hooked up once, not twice");

// ---- Export / Clear: hidden from students; shown with ?dev=1 or a teacher code ----
assert.equal(!!$("#export-log-btn"), dev, "export button: only with ?dev=1 for a student");
assert.equal(!!$("#clear-log-btn"), dev);
if (!dev) {
  $("#sign-out-btn").click();
  $('[aria-label="Class code"]').value = "teacher";
  $('[aria-label="Student code"]').value = "TCH-1111";
  $(".signin-form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await sleep(700);
  assert.ok($("#export-log-btn") && $("#clear-log-btn"), "a teacher code shows the export tools");
  assert.equal(state.session.teacher, true);
}
// give the log a tricky row, then export
research.log({ type: "answer", item: 'say "hi", ok', answer: "=1+1", correct: false });
const downloads = [];
window.URL.createObjectURL = (blob) => { downloads.push({ blob }); return "blob:test"; };
window.URL.revokeObjectURL = () => {};
globalThis.URL.createObjectURL = window.URL.createObjectURL;
globalThis.Blob = window.Blob;
window.HTMLAnchorElement.prototype.click = function () { downloads.at(-1).name = this.download; };
$("#export-log-btn").click();
assert.equal(downloads.length, 2, "two files");
const day = new Date().toISOString().slice(0, 10);
assert.deepEqual(downloads.map((d) => d.name), [`research-log-${day}.csv`, `research-log-${day}.json`]);
const csvText = await new Promise((res) => { const r = new window.FileReader(); r.onload = () => res(r.result); r.readAsText(downloads[0].blob); });
const jsonText = await new Promise((res) => { const r = new window.FileReader(); r.onload = () => res(r.result); r.readAsText(downloads[1].blob); });
assert.equal(JSON.parse(jsonText).length, log().length, "JSON has every entry");
assert.equal(csvText.split("\r\n").length - 1, log().length + 1, "CSV: a header plus one row per entry");
assert.ok(csvText.includes('"say ""hi"", ok"') && csvText.includes("'=1+1"), "CSV escaping and formula guard");
assert.ok(!csvText.toLowerCase().includes("@"), "no email-like text in the export");
// Clear log needs a confirm step
const n = log().length;
$("#clear-log-btn").click();
assert.ok($("#clear-log-confirm") && $("#clear-log-cancel") && $("#user-bar").textContent.includes(String(n)), "asks first");
assert.equal(log().length, n, "nothing deleted yet");
$("#clear-log-cancel").click();
assert.equal(log().length, n, "Cancel keeps the log");
assert.ok($("#export-log-btn"), "back to the two buttons");
$("#clear-log-btn").click();
$("#clear-log-confirm").click();
assert.equal(log().length, 0, "Yes, clear empties the log");
research.startSession({ dev }); // so the pagehide check below has a session again

// leaving the page ends the session
window.dispatchEvent(new window.Event("pagehide"));
const end = log().at(-1);
assert.equal(end.type, "session_end");
assert.equal(end.reason, "pagehide");
assert.ok(end.activeMs >= 0 && typeof end.stepTimesMs === "object", "session_end has the times");
assert.equal(research.sessionId(), null);
origLog(`research log page test passed (${dev ? "dev" : "normal"}): ${log().length} entries`);
process.exit(0);
