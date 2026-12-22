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
// A one-time pulse the first time there's something to find on a step; it clears
// itself after its own animation, and does not restart on a later redraw of the same step
assert.ok(btn().classList.contains("is-pulsing"), "pulses the first time a step has cards");
await new Promise((r) => setTimeout(r, 1700)); // the pulse's own 1.6s timeout
assert.ok(!btn().classList.contains("is-pulsing"), "pulse clears itself afterward");
$$("#flow .flow-choices button")[0]?.dispatchEvent(new window.Event("click", { bubbles: true })); // trigger a redraw
assert.ok(!btn().classList.contains("is-pulsing"), "does not pulse again on the same step");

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

// Solve: both cards now (helperCards allows the id there); but dev mode jumped here
// without actually completing Notice, so the rule card is still the letters-only
// general form, same as before Represent is solved anywhere else
jumpTo("Solve");
btn().click();
assert.equal($$(".formula-card").length, 2, "Solve: both cards");
assert.match(cardIds()[1], /a\^\{m\}/, "rule card still general: Notice not actually completed yet");
btn().click();

// Transfer: all of this concept's cards
jumpTo("Transfer");
btn().click();
assert.equal($$(".formula-card").length, 2, "Transfer: every formula card");
btn().click();

// Now actually complete Explore and Notice (not just jump past them) and check the
// rule card switches to this scenario's own numbers
jumpTo("Explore");
for (let guard = 0; guard < 30; guard++) { const d = $("#flow .btn-dev"); if (!d) break; d.click(); }
$$("#flow .flow-nav button").find((b) => b.textContent === "Next")?.click();
for (let guard = 0; guard < 30; guard++) { const d = $("#flow .btn-dev"); if (!d) break; d.click(); }
jumpTo("Solve");
btn().click();
assert.doesNotMatch(cardIds()[1], /a\^\{m\}/, "rule card now uses real numbers, Notice is actually done");
const { base, m: expM, n: expN, rule } = state.params;
const { RULES, resultExponent } = await load("js/concepts/algebra/exponentMath.js");
const ruleName = RULES[rule];
const answer = resultExponent(ruleName, expM, expN);
assert.ok(cardIds()[1].includes(String(base)) && cardIds()[1].includes(String(answer)), `rule card shows this scenario's numbers: ${cardIds()[1]}`);
btn().click();

// A concept with just one generic card (Linear): same card at every step, never the
// numbers, until Represent is actually solved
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

// Actually solve Explore, Notice and Represent (not a dev jump): the card switches to
// the student's own equation, with the story's labels in place of x and y
for (let step = 0; step < 3; step++) {
  for (let guard = 0; guard < 30; guard++) { const d = $("#flow .btn-dev"); if (!d) break; d.click(); }
  $$("#flow .flow-nav button").find((b) => b.textContent === "Next")?.click();
}
btn().click();
const { m, b } = state.params;
const { default: linear } = await load("js/concepts/algebra/linearEquation.js");
assert.equal(cardIds()[0], linear.formulaLatex(state.params), "the student's own equation, not y = mx + b");
const labels = (await load("js/data/sampleScenarios.js")).getScenario(state.concept.id, state.interest, state.concept.storyValues(state.params).variant)?.labels;
const storyLabel = (s) => s.charAt(0).toLowerCase() + s.slice(1);
assert.deepEqual(
  $$(".formula-card-sentence").map((p) => p.textContent),
  [
    `m = ${m} is the slope: how much ${storyLabel(labels.y)} changes each time ${storyLabel(labels.x)} goes up by 1.`,
    `b = ${b} is the y-intercept: the value of ${storyLabel(labels.y)} when ${storyLabel(labels.x)} is 0.`,
  ],
  "sentences use the real m, b and the story's labels"
);
btn().click();

origLog("formula helper page test passed");
