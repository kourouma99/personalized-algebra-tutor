// Graph-reading item in Solve (linear + exponential). Run with `npm test`.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT as dir, RUNS } from "../helpers.mjs";
const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
const { default: linear } = await load("js/concepts/algebra/linearEquation.js");
const { default: expo } = await load("js/concepts/algebra/exponential.js");
const engine = await load("js/core/flowEngine.js");
const { solveGraphView, niceStep } = await load("js/core/graphScale.js");
const { getScenario } = await load("js/data/sampleScenarios.js");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

// niceStep basics
ok(niceStep(10) === 2 && niceStep(100) === 20 && niceStep(8) === 1 && niceStep(4000) === 500, "nice steps");

const stats = {};
for (const concept of [linear, expo]) {
  const tableXs = concept === linear ? [0, 1, 2, 5, 8] : [0, 1, 2, 3, 5];
  for (let n = 0; n < RUNS; n++) {
    const params = concept.generateParams();
    const y = (x) => concept.evaluate(params, x);
    const values = concept.storyValues(params);
    const scenario = getScenario(concept.id, ["sports", "music", "gaming", "animals"][n % 4], values.variant);
    const run = engine.createRun(concept.flow, concept, params, { scenario, values });
    const solve = run.steps[3];
    const [question, read] = solve.items;
    ok(question.id === "solve-question" && read.id === "solve-read", "solve has the reading item second");

    // highlight = the Solve answer's point, on the curve
    const h = solve.graphHighlight;
    ok(h.afterItem === "solve-question" && Math.abs(y(h.x) - h.y) < 1e-9, "highlight is on the curve");
    if (concept === linear && params.m < 0) ok(h.x === question.answer && h.y === question.target, "reverse: point (answer x, target)");
    else ok(h.x === question.qx && h.y === question.answer, "forward: point (qx, answer)");

    // reading x: small, inside the graph, not in the table, not the highlighted x
    // (exponential has no whole x left over: 0..5 is the table plus the Solve x, so it reads a table x)
    ok(read.readX > params.xMin && read.readX <= solveGraphView(concept, params, h).xMax && read.readX !== h.x, `readX ${read.readX}`);
    ok(concept === expo || !tableXs.includes(read.readX), "reading x is not a table x");
    ok(Number.isInteger(read.readX), "x counts things: the reading x is a whole number");
    {
      // readable: not squeezed against the bottom or top of the graph
      const v = solveGraphView(concept, params, h), ry = y(read.readX), H = v.box[1] - v.box[3];
      ok(Math.min(ry - v.box[3], v.box[1] - ry) / H >= 0.05, `y at the reading x is not squeezed against an axis (${ry}, box ${v.box})`);
      // the answer point and its label stay 10% from every edge, the bottom included
      const m = 0.1 - 1e-9;
      ok((v.box[0] === 0 || h.x - v.box[0] >= m * (v.box[2] - v.box[0])) && v.box[2] - h.x >= m * (v.box[2] - v.box[0]), "answer point 10% from the left and right");
      ok((v.box[3] === 0 || h.y - v.box[3] >= m * H) && v.box[1] - h.y >= m * H, "answer point 10% from the bottom and top");
    }

    // ONE graph for Solve: the normal x range, stretched to include the highlighted
    // answer (e.g. x up to 11), with a fine grid for the reading tolerance
    const view = solveGraphView(concept, params, h);
    ok(view.box[2] >= h.x, "graph contains the highlighted answer");
    ok(read.readingGraph && read.readingGraph.params === params && read.readingGraph.highlight.x === h.x && read.readingGraph.highlight.y === h.y,
      "item asks for the one Solve graph, with the highlight");
    ok(read.yStep === view.yStep, "tolerance uses that graph's grid step");
    ok(view.box[0] <= params.xMin && view.box[2] >= params.xMax, `graph covers at least the normal x range: ${view.box}`);
    ok(read.readX >= view.box[0] && read.readX <= view.box[2], "reading x inside the graph");
    const height = view.box[1] - view.box[3];
    ok(height / view.yStep >= 6, `fine grid: ${(height / view.yStep).toFixed(1)} lines`);
    const ans = y(read.readX), half = view.yStep / 2;
    ok(read.check(String(ans)) && read.check(String(ans + half * 0.99)) && read.check(String(ans - half * 0.99)), "within half a step accepted");
    ok(read.check(String(ans + half * 1.02)) === false && read.check(String(ans - half * 1.02)) === false, "beyond half a step rejected");
    ok(read.check(engine.autoAnswerFor(read)), "dev auto-answer");
    ok(read.hints.length === 2 && read.hints.every((t) => !/undefined|NaN/.test(t)), "hints");

    // visibility: Solve has no outer "graph" representation at all (its one graph lives
    // inside the reading item); the reading item itself still only appears after the answer
    engine.skipStep(run, 2);
    ok(!engine.visibleRepresentations(run, 3).includes("graph"), "no outer graph before the answer");
    ok(engine.visibleItems(run, 3).length === 1, "reading item hidden before the answer");
    engine.submitAnswer(run, 3, "solve-question", String(question.answer));
    ok(!engine.visibleRepresentations(run, 3).includes("graph"), "still no outer graph after the answer");
    ok(!engine.visibleRepresentations(run, 3).includes("formula"), "formula still hidden (Represent skipped)");
    const hl = engine.graphHighlightFor(run, 3);
    ok(hl && hl.x === h.x && hl.y === h.y, "highlight data available after the answer (for the reading item's own graph)");
    ok(engine.visibleItems(run, 3).at(-1).id === "solve-read", "reading item appears");
    ok(!engine.isStepComplete(run, 3), "Solve not complete until the reading is done");
    const r = engine.submitAnswer(run, 3, "solve-read", String(ans));
    ok(r.status === "correct" && r.entry.item === "solve-read" && r.entry.step === "solve", "reading logged");
    ok(engine.isStepComplete(run, 3), "complete");

    stats[concept.id] = stats[concept.id] ?? { steps: {}, stretched: 0 };
    stats[concept.id].steps[view.yStep] = (stats[concept.id].steps[view.yStep] ?? 0) + 1;
    if (view.xMax > params.xMax) stats[concept.id].stretched++;
  }
}
for (const [id, s] of Object.entries(stats)) {
  console.log(`${id}: graph stretched past the table in ${s.stretched}/${RUNS}; y-grid steps:`, s.steps);
}
const sample = engine.createRun(linear.flow, linear, { m: 3, b: 12, xMin: 0, xMax: 10 }, {}, () => 0.3);
const read = sample.steps[3].items[1];
console.log("sample:", read.prompt, "| answer:", read.answerText, "\n  1:", read.hints[0], "\n  2:", read.hints[1]);
console.log(`\nAll ${checks} graph-reading checks passed.`);
