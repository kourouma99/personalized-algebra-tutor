// Exponent Rules guided flow in the real page (jsdom, KaTeX/JSXGraph stubbed). run with `npm test`
// Walks the whole worksheet once for each rule (product, quotient, power).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

import { ROOT as dir, signInForTests } from "../helpers.mjs";
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: "http://localhost:3000/", pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.scrollIntoView = () => {};
globalThis.katex = { render: (latex, el) => { el.textContent = latex; } };
const boards = [];
window.JXG = {
  JSXGraph: {
    initBoard: (id) => { const board = { id, create: () => ({ on() {}, setAttribute() {} }) }; boards.push(board); return board; },
    freeBoard() {},
  },
};
globalThis.JXG = window.JXG;
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };

const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
await load("js/main.js");
await new Promise((r) => setTimeout(r, 10));
await signInForTests();
const { state } = await load("js/state.js");
const { LINES } = await load("js/views/feedbackText.js");
const { RULES } = await load("js/concepts/algebra/exponentMath.js");
const wrongLines = [...LINES.wrong, ...LINES.wrongTable, ...LINES.wrongGraph];
const assertLine = (text, pool) => assert.ok(pool.includes(text) || pool.some((l) => text.startsWith(l)), `feedback: "${text}"`);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const hidden = (id) => document.getElementById(id).hidden;
const nav = (label) => $$("#flow .flow-nav button").find((b) => b.textContent === label);
const help = (label) => $$("#flow .flow-help button").find((b) => b.textContent === label);
const submit = (form) => form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
const lastFeedback = () => $$("#flow .flow-feedback").at(-1).textContent;
const item = (id) => state.flowRun.steps[state.step].items.find((i) => i.id === id);
function type(values, form = $$("#flow form").at(-1)) {
  const inputs = [...form.querySelectorAll("input:not([disabled]):not([data-done])")];
  values.forEach((v, i) => { inputs[i].value = v === null ? "" : String(v); });
  submit(form);
}
function pick(id, right) {
  const it = item(id);
  const i = it.options.findIndex((o) => it.check(o.key) === right);
  [...$$("#flow .flow-choices").at(-1).querySelectorAll("button")][i].click();
}
const pickKey = (id, key) => {
  const it = item(id);
  [...$$("#flow .flow-choices").at(-1).querySelectorAll("button")][it.options.findIndex((o) => o.key === key)].click();
};

$$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").click();
assert.ok(state.concept.id === "exponent-rules" && state.flowRun && !hidden("flow"), "Exponent Rules has a guided flow");
assert.ok(hidden("graph") && hidden("table") && hidden("number-line") && hidden("forms"), "no graph, no table");
assert.ok(!$("#flow .btn-dev"), "no dev buttons without ?dev=1");

const interestButtons = () => $$("#interest-picker .interest-buttons button");
const covered = new Set();

async function walk(targetRule, interestIndex) {
  // new scenarios until the rule we want comes up
  for (let i = 0; i < 300 && state.params.rule !== targetRule; i++) document.getElementById("new-scenario-btn").click();
  assert.equal(state.params.rule, targetRule, "got the rule we wanted");
  interestButtons()[interestIndex].click();
  if (state.params.rule !== targetRule) for (let i = 0; i < 300 && state.params.rule !== targetRule; i++) document.getElementById("new-scenario-btn").click();

  const { base: B, m, n } = state.params;
  const rule = RULES[targetRule];
  const answer = { product: m + n, quotient: m - n, power: m * n }[rule];
  covered.add(rule);
  const story = $("#scenario");
  assert.ok($("#scenario h2")?.textContent, "story title");
  assert.ok(story.textContent.includes(String(B)) && !/\{(base|m|n)\}/.test(story.textContent), `story filled in: ${story.textContent}`);
  if (rule === "quotient") assert.ok(/how many .* left/.test(story.textContent), "the quotient story asks its question");
  assert.equal($$("#step-sequence li").length, 5, "five steps (Represent merged into Notice)");
  assert.equal($$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").getAttribute("aria-pressed"), "true", "shown in the picker");
  origLog(`rule: ${rule}, base ${B}, m ${m}, n ${n}, story: ${$("#scenario h2").textContent}`);

  // 1. Explore
  assert.ok(!hidden("scenario") && hidden("formula") && hidden("forms") && hidden("representations"), "story only at the start");
  assert.match($("#flow .flow-prompt").textContent, /Predict/);
  assert.equal($$("#flow .flow-choices button").length, 3);
  pick("explore-predict", false);
  assertLine(lastFeedback(), wrongLines);
  help("Need a hint?").click();
  pick("explore-predict", true);
  assertLine($("#flow .flow-feedback").textContent, LINES.correct);
  assert.equal($$("#flow .flow-item").length, 2, "contrast question appears");
  assert.ok(/Together/.test($$("#flow .flow-prompt").at(-1).textContent), "contrast story: two separate amounts");
  pickKey("explore-contrast", "yes");
  assertLine(lastFeedback(), wrongLines);
  pickKey("explore-contrast", "no");
  nav("Next").click();

  // 2. Notice: a table of examples
  assert.equal($$("#flow .flow-examples tbody tr").length, 4, "4 examples");
  assert.deepEqual($$("#flow .flow-examples th").map((th) => th.textContent), ["Expression", "Written out", rule === "quotient" ? "Factors left" : "Factors in all", "Answer: exponent"]);
  const cells = state.flowRun.steps[1].items.filter((i) => i.group);
  assert.ok(cells.length >= 4 && cells.length <= 6, `4-6 open boxes (1-2 of each column prefilled): ${cells.length}`);
  assert.equal($$("#flow .flow-examples input").length, cells.length, "one box per open cell");
  assert.equal($$("#flow .flow-examples td.is-given").length, 8 - cells.length, "prefilled cells shown read-only");
  assert.equal($$("#flow .flow-examples input")[0].inputMode, "decimal");
  assert.ok($("#flow .flow-examples td .katex, #flow .flow-examples td") && $("#flow .flow-examples td").textContent.includes("^{"), "expressions are math");
  assert.equal($$("#flow .flow-item").length, 1, "the question waits for the table");
  // a wrong answer in one box, the rest right (an "exponent" column cell, so the hint
  // text is guaranteed to mention the exponent, regardless of which cells are prefilled)
  const wrongAt = cells.findIndex((c) => c.col === "exponent");
  const expectedRow = cells[wrongAt].row + 1;
  const values = cells.map((c) => c.answer);
  values[wrongAt] += 1;
  type(values);
  assert.equal($$("#flow .flow-examples input.is-wrong").length, 1, "one wrong box marked");
  assertLine($("#flow .flow-table-scroll").parentElement.querySelector(".flow-feedback").textContent.replace(/ \(check row.*\)$/, ""), LINES.wrongTable);
  assert.match($("#flow .flow-feedback").textContent, new RegExp(`\\(check row ${expectedRow}\\)`));
  help("Need a hint?").click();
  assert.equal($$("#flow .flow-hint").length, 1, "hint for the wrong box");
  assert.match($$("#flow .flow-hint")[0].textContent, /exponent|factors|answer/);
  type([cells[wrongAt].answer]);
  assert.equal($$("#flow .flow-item").length, 2, "the question about the exponents appears");
  assertLine($("#flow .flow-feedback").textContent, LINES.correct);
  assert.deepEqual($$("#flow .flow-choices button").map((b) => b.textContent).sort(), ["Add them", "Divide them", "Multiply them", "Subtract them"]);
  pick("notice-rule", false);
  assertLine(lastFeedback(), wrongLines);
  pick("notice-rule", true);
  assert.equal($$("#flow .flow-item").length, 3, "the rule question (Represent, merged in) appears next");

  // Represent, merged into the bottom of Notice: type the rule (with letters),
  // then pick the true statement. Still the same step: Next stays disabled until both are done.
  const box = $("#flow input");
  assert.equal(box.inputMode, "text", "text keyboard for the rule");
  type(["!!"]);
  assert.match(lastFeedback(), /using m and n/);
  type([{ product: "m*n", quotient: "n-m", power: "m+n" }[rule]]);
  assertLine(lastFeedback(), wrongLines);
  help("Need a hint?").click();
  type([{ product: "n + m", quotient: "m − n", power: "m × n" }[rule]]);
  assertLine($$("#flow .flow-feedback")[0].textContent, LINES.correct);
  assert.ok(hidden("formula") && hidden("forms"), "rule not shown before Represent is done");
  const matchButtons = () => [...$$("#flow .flow-choices").at(-1).querySelectorAll("button")];
  assert.equal(matchButtons().length, 4, "four statements");
  assert.ok(matchButtons().some((b) => b.textContent.includes(`x^{${m}} + x^{${n}} = x^{${m + n}}`)), "sum trap statement");
  pickKey("represent-match", "sum");
  assertLine(lastFeedback(), wrongLines);
  pick("represent-match", true);
  nav("Next").click();

  // 3. Solve: the rule and the example appear; big and reverse cases
  assert.ok(!hidden("formula") && !hidden("forms") && !hidden("representations"), "rule and example shown after Represent");
  assert.equal($("#formula h2").textContent, "The rule");
  assert.ok($("#formula").textContent.includes("a^{m}"), "general rule");
  assert.equal($$("#forms .forms-line").length, 2, "two forms");
  assert.deepEqual($$("#forms .forms-title").map((t) => t.textContent), ["Written out", "Exponent form"]);
  assert.ok($$("#forms .forms-line")[1].textContent.includes(`${B}^{${answer}}`), "exponent form shows the answer");
  assert.ok(hidden("graph") && hidden("table"));
  const big = item("solve-big");
  type([big.answer + 1]);
  assertLine(lastFeedback(), wrongLines);
  type([big.answer]);
  const reverse = item("solve-reverse");
  type([reverse.answer]);
  nav("Next").click();

  // 4. Explain: explain-why is a fill-in-the-blank tied to m and n (checked from
  // code); explain-contrast (the sum trap) stays a multiple-choice question
  const why = item("explain-why");
  assert.equal(why.type, "pair", "explain-why has three blanks, not multiple choice");
  const wrongBlanks = [...why.autoAnswer];
  wrongBlanks[2] = String(Number(wrongBlanks[2]) + 1);
  type(wrongBlanks);
  assertLine(lastFeedback(), wrongLines);
  type(why.autoAnswer);
  pickKey("explain-contrast", "can");
  assertLine(lastFeedback(), wrongLines);
  pick("explain-contrast", true);
  nav("Next").click();

  // 5. Transfer: no story
  assert.ok(hidden("scenario") && hidden("formula") && hidden("forms"), "no story, no rule");
  type([8]);
  type([5]);
  type([6]);
  type([0]);
  type([-3]);
  pickKey("transfer-sum", "add");
  assertLine(lastFeedback(), wrongLines);
  pickKey("transfer-sum", "right");
  assert.equal($("#flow [data-unit=\"transfer-sum\"]").dataset.done, "true", "finished question marked done");
  pick("transfer-same", true);
  assert.match($("#flow .flow-done").textContent, /finished every step/);
  assert.ok($(".flow-complete h3"), "Worksheet complete");
  const log = state.responses.filter((r) => r.type === "answer");
  assert.ok(log.length >= 30 && log.some((r) => r.item === "represent-rule" && r.correct === false), "answers logged, including the typed rule");
  assert.ok(state.responses.some((r) => r.type === "hint") && state.responses[0].type === "new_scenario", "hints and the new scenario are logged");
}

await walk(0, 2);
await walk(1, 0);
await walk(2, 3);
assert.equal(covered.size, 3, "all three rules walked through");
await walk(0, 1);
await walk(1, 1);

// Leaving for another concept hides the forms card again
$$("#concept-picker button").find((b) => b.textContent === "Linear").click();
assert.ok(hidden("forms"), "forms hidden for other concepts");
$$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").click();
assert.ok(hidden("forms") && state.step === 0, "starts again at step 1");
origLog("exponent rules page test passed");
