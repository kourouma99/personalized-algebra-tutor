// Sign-in screen in the real page (jsdom, KaTeX/JSXGraph stubbed). Run with `npm test`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { ROOT, load } from "../helpers.mjs";

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: "http://localhost:3000/", pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.scrollIntoView = () => {};
globalThis.katex = { render: (latex, el) => { el.textContent = latex; } };
window.JXG = { JSXGraph: { initBoard: () => ({ create: () => ({ on() {}, setAttribute() {} }) }), freeBoard() {} } };
globalThis.JXG = window.JXG;
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };

await load("js/main.js");
await new Promise((r) => setTimeout(r, 10));
const { state } = await load("js/state.js");

const $ = (s) => document.querySelector(s);
const hidden = (id) => document.getElementById(id).hidden;
const mascotState = () => $(".signin-mascot .mascot").dataset.state;
const classInput = () => $('[aria-label="Class code"]');
const studentInput = () => $('[aria-label="Student code"]');
const submitForm = (classCode, studentCode) => {
  classInput().value = classCode;
  studentInput().value = studentCode;
  $(".signin-form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
};

// Before signing in: the app is hidden, the sign-in screen is not, and no app state exists yet
assert.ok(!hidden("sign-in-screen"), "sign-in screen shown first");
assert.ok(document.getElementById("app").hidden, "app hidden before sign-in");
assert.equal(state.session, null, "no session yet");
assert.equal(mascotState(), "idle", "mascot starts idle");

// The mascot covers its eyes while the student code is being typed
studentInput().focus();
assert.equal(mascotState(), "covering", "mascot covers its eyes while typing the student code");
studentInput().blur();
assert.equal(mascotState(), "idle", "back to idle after leaving the field");

// A wrong class code: shrug, an error, the app stays hidden
submitForm("NOPE", "MATH-4821");
assert.equal(mascotState(), "shrug", "shrug on a bad class code");
assert.match($(".signin-error").textContent, /class code/i);
assert.ok($(".signin-error").classList.contains("is-error"));
assert.ok(document.getElementById("app").hidden, "still locked out");

// A wrong student code: shrug, a different error. (No auto-focus back to the field:
// that would immediately flip the mascot to "covering" and hide the shrug.)
submitForm("DEMO", "nope");
assert.equal(mascotState(), "shrug", "shrug on a bad student code");
assert.match($(".signin-error").textContent, /student code/i);

// The real demo codes: happy mascot, then the app appears and the session is recorded
submitForm("demo", "math-4821"); // case-insensitive
assert.equal(mascotState(), "happy", "happy right after a correct sign-in");
assert.ok(document.getElementById("app").hidden, "app waits for the happy animation to be seen");
await new Promise((r) => setTimeout(r, 500));
assert.ok(!document.getElementById("app").hidden, "app shown after signing in");
assert.ok(hidden("sign-in-screen"), "sign-in screen hidden once signed in");
assert.deepEqual(state.session, { classCode: "DEMO", studentCode: "MATH-4821" }, "session recorded, normalized");
assert.ok(state.concept, "the app actually started (a concept is loaded)");

origLog("sign-in page test passed");
