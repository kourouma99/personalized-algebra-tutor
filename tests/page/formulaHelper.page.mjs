// Formula helper button in the real page (jsdom, KaTeX/JSXGraph stubbed). Run with `npm test`.
// Uses ?dev=1 so every step is reachable from the step bar without answering anything.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { ROOT, load, signInForTests } from "../helpers.mjs";

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: "http://localhost:3000/?dev=1", pretendToBeVisual: true });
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
await signInForTests();
const { state } = await load("js/state.js");

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const btn = () => $("#formula-helper-btn");
const panel = () => $("#formula-helper-panel");
const cardIds = () => $$(".formula-card-math").map((m) => m.textContent);
// The step bar only renders a clickable link for steps OTHER than the current one
// (see core/sequence.js), so jump by the step's visible title, not by array index.
const stepLinks = () => $$("#step-sequence .step-link");
const jumpTo = (title) => stepLinks().find((b) => b.textContent === title)?.click();

$$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").click();
assert.ok(!btn().closest(".formula-helper").hidden, "helper button shown once a flow is running");
assert.equal(panel().hidden, true, "panel starts closed");
assert.equal(btn().getAttribute("aria-expanded"), "false");
assert.ok(
  $(".formula-helper-header").contains($(".formula-helper-line")) && $(".formula-helper-header").contains($(".formula-helper-close")),
  "the line and close button share a header row, not one laid over the other"
);

// Explore (step 0): only the safe "exponent-notation" card, never the rule
btn().click();
assert.equal(panel().hidden, false, "panel opens");
assert.equal(btn().getAttribute("aria-expanded"), "true");
assert.ok($(".formula-helper-line").textContent.length > 0, "a flavor line is shown");
assert.equal($$(".formula-card").length, 1, "Explore: one card only");
assert.match(cardIds()[0], /a\^\{?n\}?/, "the exponent-notation card, not the rule");
// opens and closes go to the research log (core/researchLog.js logHelper), with the step they happened on
const researchLog = await load("js/core/researchLog.js");
const helperEvents = () => researchLog.entries().filter((e) => e.type.startsWith("helper_"));
assert.ok(helperEvents().some((e) => e.type === "helper_open" && e.helper === "formula" && e.step === "explore"), "helper_open logged with the step id");

// Close with Escape
const esc = new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true });
panel().dispatchEvent(esc);
assert.equal(panel().hidden, true, "Escape closes the panel");
assert.equal(document.activeElement, btn(), "focus returns to the button");
assert.ok(helperEvents().some((e) => e.type === "helper_close" && e.helper === "formula" && e.step === "explore"), "helper_close logged");
assert.deepEqual(helperEvents().map((e) => e.type), ["helper_open", "helper_close"], "one open, one close");
assert.ok(helperEvents().every((e) => e.studentCode === "TEST-1234" && e.classCode === "DEMO" && e.sessionId), "with the session and the sign-in codes");

// Clicking inside the panel (e.g. a card) does not close it
btn().click();
assert.equal(panel().hidden, false, "reopened");
$(".formula-card").dispatchEvent(new window.Event("click", { bubbles: true }));
assert.equal(panel().hidden, false, "a click inside the panel does not close it");

// A click anywhere outside the helper closes it, same salute as any other close
document.querySelector("h1").dispatchEvent(new window.Event("click", { bubbles: true }));
assert.equal(panel().hidden, true, "click outside closes the panel");
assert.equal(btn().getAttribute("aria-expanded"), "false");
assert.equal($(".formula-helper .mascot").dataset.state, "salute", "the closing salute still plays");

// Notice (now includes Represent): still only exponent-notation, never the rule
jumpTo("Notice");
btn().click();
assert.equal($$(".formula-card").length, 1, "Notice: still one card only");
assert.doesNotMatch($(".formula-helper-cards").textContent, /\\cdot a\^\{n\}|\\div a\^\{n\}|a\^\{m \\cdot n\}/, "no rule leaked in Notice");
btn().click(); // close

// Solve: both cards now (the rule has been discovered by this point)
jumpTo("Solve");
btn().click();
assert.equal($$(".formula-card").length, 2, "Solve: both cards");
btn().click();

// Transfer: all of this concept's cards
jumpTo("Transfer");
btn().click();
assert.equal($$(".formula-card").length, 2, "Transfer: every formula card");
btn().click();

// A concept with just one generic card (Linear): same card at every step, never the numbers
$$("#concept-picker button").find((b) => b.textContent === "Linear").click();
btn().click();
assert.equal($$(".formula-card").length, 1, "Linear: one card");
assert.match(cardIds()[0], /y\s*=\s*mx\s*\+\s*b/, "the generic form, not this scenario's m and b");
assert.deepEqual(
  $$(".formula-card-sentence").map((p) => p.textContent),
  ["m is the slope: how much y changes each time x goes up by 1.", "b is the y-intercept: the value of y when x = 0."],
  "generic sentences, no scenario numbers"
);
btn().click();

origLog("formula helper page test passed");
