// The REAL page (index.html + main.js) with the REAL JSXGraph 1.10.1 and KaTeX 0.16.11 in jsdom.
// Clicks every concept and fails on any thrown error or console.error.
// node tests/real/page.real.mjs [url query, e.g. "?dev=1"]  (npm run test:real runs both)
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { JSDOM, VirtualConsole } from "jsdom";

import { ROOT as dir, RUNS } from "../helpers.mjs";
const query = process.argv[2] ?? "";
const require = createRequire(import.meta.url);

const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", (e) => errors.push(`jsdomError: ${e.message} ${e.detail?.stack ?? ""}`));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: `http://localhost:3000/${query}`, pretendToBeVisual: true, virtualConsole });
const { window } = dom;

// jsdom has no layout: give elements a size and the SVG helpers JSXGraph calls
Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => 600 });
Object.defineProperty(window.HTMLElement.prototype, "clientHeight", { get: () => 360 });
window.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 40, height: 14 });
window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const matrix = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, scale: matrix, translate: matrix, inverse: matrix, multiply: matrix });
window.SVGElement.prototype.getScreenCTM = matrix;
window.SVGElement.prototype.getCTM = matrix;
window.SVGElement.prototype.createSVGMatrix = matrix;
window.SVGElement.prototype.createSVGPoint = () => ({ x: 0, y: 0, matrixTransform() { return { x: 0, y: 0 }; } });
window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 600, bottom: 360, width: 600, height: 360, x: 0, y: 0 });
window.Element.prototype.scrollIntoView = () => {};

globalThis.window = window;
globalThis.document = window.document;
for (const k of ["HTMLElement", "SVGElement", "Node", "Element", "getComputedStyle", "matchMedia", "requestAnimationFrame"]) {
  if (!(k in globalThis)) globalThis[k] = typeof window[k] === "function" && k[0] === k[0].toLowerCase() ? window[k].bind(window) : window[k];
}
globalThis.CSS = { escape: (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`), supports: () => true };
for (const [k, v] of Object.entries({ appVersion: "5.0 (Windows)", userAgent: "Mozilla/5.0 (Windows NT 10.0) jsdom", maxTouchPoints: 0 })) {
  try { Object.defineProperty(globalThis.navigator, k, { value: v, configurable: true }); } catch {}
}
globalThis.JXG = require(path.join(dir, "node_modules/jsxgraph/distrib/jsxgraphcore.js"));
window.JXG = globalThis.JXG;
window.JXG.Options.board.renderer = "svg";
globalThis.katex = require(path.join(dir, "node_modules/katex/dist/katex.js"));
window.katex = globalThis.katex;

const origError = console.error;
console.error = (...a) => errors.push(`console.error: ${a.map((x) => x?.stack ?? String(x)).join(" ")}`);
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };
process.on("uncaughtException", (e) => {
  // a failed assertion in this script must fail the run, not be swallowed
  if (e?.code === "ERR_ASSERTION") { origLog(`FAILED: ${e.message}`); process.exit(1); }
  errors.push(`uncaught: ${e.stack}`);
});

const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
// the app sits behind the demo sign-in: start these tests signed in
window.sessionStorage.setItem("tutor.demo.session", JSON.stringify({ email: "demo@udmercy.edu", name: "Demo Student" }));
await load("js/main.js");
await new Promise((r) => setTimeout(r, 20));
const { state } = await load("js/state.js");
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const hidden = (id) => document.getElementById(id).hidden;

function report(label) {
  if (errors.length) {
    origLog(`\n${label}: ${errors.length} error(s)`);
    for (const e of errors.slice(0, 3)) origLog("  " + e.split("\n").slice(0, 6).join("\n  "));
  }
}

for (const name of ["Quadratic", "Exponential", "Linear", "Exponent Rules", "Quadratic"]) {
  const btn = $$("#concept-picker button").find((b) => b.textContent === name);
  assert.ok(btn, `concept button ${name}`);
  errors.length = 0;
  try { btn.click(); } catch (e) { errors.push(`click threw: ${e.stack}`); }
  await new Promise((r) => setTimeout(r, 10));
  report(name);
  assert.deepEqual(errors, [], `${name}: no errors`);
  if (name === "Quadratic") {
    assert.equal(state.concept.id, "quadratic");
    assert.ok(state.flowRun && !hidden("flow") && !hidden("step-sequence"), "quadratic: guided flow");
    assert.ok($("#scenario h2")?.textContent, "quadratic story shown");
    assert.ok($("#flow .katex"), "quadratic worksheet math rendered by KaTeX");
    for (const interest of $$("#interest-picker .interest-buttons button")) {
      errors.length = 0;
      interest.click();
      report(`Quadratic / ${interest.textContent}`);
      assert.deepEqual(errors, [], `quadratic ${interest.textContent}: no errors`);
      assert.ok($("#scenario h2"), `quadratic ${interest.textContent} story`);
    }
    for (let i = 0; i < 20; i++) {
      errors.length = 0;
      document.getElementById("new-scenario-btn").click();
      report(`Quadratic new scenario ${i}`);
      assert.deepEqual(errors, [], "quadratic new scenario: no errors");
    }
  } else {
    assert.ok(state.flowRun && !hidden("flow"), `${name}: guided flow`);
  }
}
origLog("real page test passed: Quadratic, Exponential, Linear, Exponent Rules, Quadratic again — no errors");

// Exponent Rules with the real KaTeX: every story and every step renders, and there is no graph
{
  const { default: rulesConcept } = await load("js/concepts/algebra/exponentRules.js");
  const { submitAnswer, autoAnswerFor } = await load("js/core/flowEngine.js");
  $$("#concept-picker button").find((b) => b.textContent === "Exponent Rules").click();
  assert.equal(state.concept, rulesConcept);
  for (const interest of $$("#interest-picker .interest-buttons button")) {
    for (let round = 0; round < 6; round++) {
      errors.length = 0;
      if (round === 0) interest.click();
      else document.getElementById("new-scenario-btn").click();
      assert.ok($("#scenario .katex"), `${interest.textContent}: story math rendered by KaTeX`);
      // answer everything with the right answers, then draw every step with the real KaTeX
      const run = state.flowRun;
      run.steps.forEach((step, s) => step.items.forEach((it) => submitAnswer(run, s, it.id, autoAnswerFor(it))));
      document.getElementById("graph-mode-btn").click(); // redraws the page, so Next is enabled
      document.getElementById("graph-mode-btn").click();
      for (let s = 0; s < run.steps.length; s++) {
        assert.equal(state.step, s);
        assert.ok($("#flow .katex"), `step ${s + 1}: worksheet math rendered by KaTeX`);
        assert.ok(hidden("graph") && hidden("table"), "exponent rules: no graph or table on any step");
        if (s === 3) assert.ok($("#forms .katex") && $("#formula .katex"), "Solve: the rule and the example are rendered by KaTeX");
        if (s < run.steps.length - 1) $$("#flow .flow-nav button").find((b) => b.textContent === "Next").click();
      }
      report(`Exponent Rules / ${interest.textContent} round ${round}`);
      assert.deepEqual(errors, [], `exponent rules ${interest.textContent}: no errors`);
    }
  }
  origLog("real page test: Exponent Rules rendered with KaTeX for every interest — no errors");
}

// A concept WITHOUT a flow still gets the all-at-once page, with real JSXGraph and KaTeX,
// and no step bar. (All three concepts have flows now, so remove quadratic's for a moment.)
{
  const { default: quadMod } = await load("js/concepts/algebra/quadratic.js");
  const savedFlow = quadMod.flow;
  quadMod.flow = undefined;
  errors.length = 0;
  $$("#concept-picker button").find((b) => b.textContent === "Linear").click();
  $$("#concept-picker button").find((b) => b.textContent === "Quadratic").click();
  report("all-at-once fallback");
  assert.deepEqual(errors, [], "all-at-once page: no errors");
  assert.ok(!state.flowRun && hidden("flow") && hidden("step-sequence"), "no flow: worksheet and step bar hidden");
  assert.ok(!hidden("table") && !hidden("formula") && !hidden("graph") && $$("#table tbody tr").length > 0, "all-at-once page shown");
  assert.ok($("#formula .katex"), "formula rendered by KaTeX");
  const board = Object.values(window.JXG.boards).find((b) => b.container === "graph-surface");
  assert.ok(board && board.objectsList.some((o) => o.elType === "curve"), "graph drawn");
  quadMod.flow = savedFlow;
  $$("#concept-picker button").find((b) => b.textContent === "Linear").click();
  origLog("all-at-once fallback (concept without a flow) OK");
}

// With ?dev=1: leave each guided flow from every step (answered or not) to Quadratic
if (query.includes("dev=1")) {
  const click = (name) => $$("#concept-picker button").find((b) => b.textContent === name).click();
  const devAnswerStep = () => { for (let g = 0; g < 20 && $$("#flow .btn-dev").length; g++) $$("#flow .btn-dev")[0].click(); };
  let failures = 0;
  for (const from of ["Linear", "Exponential", "Quadratic", "Exponent Rules"]) {
    for (let stepIndex = 0; stepIndex < 6; stepIndex++) {
      for (const answered of [false, true]) {
        click(from);
        if (stepIndex > 0) [...$$("#step-sequence li")][stepIndex].querySelector("button").click();
        if (answered) devAnswerStep();
        errors.length = 0;
        try { click("Quadratic"); } catch (e) { errors.push("click threw: " + e.stack); }
        await new Promise((r) => setTimeout(r, 5));
        const okPage = state.concept.id === "quadratic" && state.flowRun && state.step === 0 && !hidden("flow") && !!$("#scenario h2");
        if (errors.length || !okPage) {
          failures++;
          report(`${from} step ${stepIndex}${answered ? " (answered)" : ""} -> Quadratic${okPage ? "" : " [page wrong]"}`);
        }
        errors.length = 0;
        document.getElementById("graph-mode-btn").click();
        document.getElementById("graph-mode-btn").click();
        if (errors.length) { failures++; report(`explore toggle after ${from} step ${stepIndex}`); }
      }
    }
  }
  origLog(failures ? `${failures} failing path(s)` : "all paths to Quadratic OK");
  assert.equal(failures, 0, "every path to Quadratic works");
}
