// Solve graph layout, for every concept: the answer point and the reading question's x stay
// inside the middle (10%-90%) of the board, the reading x is a whole number on a grid line in
// the middle half of the x range, and the coordinate label goes away from the line.
// Run with `npm test` (or node tests/logic/solveGraphLayout.test.mjs).
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { default: linear } = await load("js/concepts/algebra/linearEquation.js");
const { default: expo } = await load("js/concepts/algebra/exponential.js");
const { default: quad } = await load("js/concepts/algebra/quadratic.js");
const engine = await load("js/core/flowEngine.js");
const { solveGraphView } = await load("js/core/graphScale.js");
const { labelPlacement } = await load("js/core/graphProbe.js");
const { getScenario } = await load("js/data/sampleScenarios.js");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const N = 200;
const interests = ["sports", "music", "gaming", "animals"];
const EPS = 1e-9;

for (const concept of [linear, expo, quad]) {
  for (let n = 0; n < N; n++) {
    const params = concept.generateParams();
    const values = concept.storyValues(params);
    const scenario = getScenario(concept.id, interests[n % 4], values.variant);
    const run = engine.createRun(concept.flow, concept, params, { scenario, values });
    const solve = run.steps.find((s) => s.id === "solve");
    const read = solve.items.find((i) => i.id === "solve-read");
    const h = solve.graphHighlight;
    const view = solveGraphView(concept, params, h);
    const [left, top, right, bottom] = view.box;
    const W = right - left, H = top - bottom;
    const tag = `${concept.id} #${n} ${JSON.stringify(params)}`;
    // (an edge at 0 is the axis itself: the data starts there, so it has no margin to measure)
    const inMiddle = (x, y) =>
      (left === 0 || x >= left + 0.1 * W - EPS) && x <= left + 0.9 * W + EPS &&
      (bottom === 0 || y >= bottom + 0.1 * H - EPS) && y <= bottom + 0.9 * H + EPS;

    // the answer point is inside the 10%-90% box
    ok(inMiddle(h.x, h.y), `${tag}: answer point (${h.x}, ${h.y}) in the 10-90% box ${view.box}`);
    // so is the point the student reads at
    const ry = concept.evaluate(params, read.readX);
    ok(inMiddle(read.readX, ry), `${tag}: reading point (${read.readX}, ${ry}) in the 10-90% box ${view.box}`);
    // everything plotted fits, with the edges on grid lines
    ok(left <= params.xMin && right >= view.xMax && bottom <= 0, `${tag}: all data inside ${view.box}`);
    {
      const allYs = Array.from({ length: view.xMax - params.xMin + 1 }, (_, i) => concept.evaluate(params, params.xMin + i));
      const nonNegative = params.xMin >= 0 && allYs.every((v) => v >= 0) && h.y >= 0;
      ok(!nonNegative || (left === 0 && bottom === 0), `${tag}: non-negative data: axes start at 0 (${view.box})`);
    }
    for (const [v, step] of [[left, view.xStep], [right, view.xStep], [top, view.yStep], [bottom, view.yStep]]) {
      ok(Math.abs(v / step - Math.round(v / step)) < 1e-6, `${tag}: edge ${v} is on a grid line (step ${step})`);
    }
    // about 15% of the data past the answer point and the data (top and right)
    ok(right - Math.max(view.xMax, h.x) >= 0.14 * (view.xMax - params.xMin) - view.xStep + EPS, `${tag}: room right of the data`);
    ok(top - Math.max(h.y, ...Array.from({ length: view.xMax - params.xMin + 1 }, (_, i) => concept.evaluate(params, params.xMin + i))) >= 0, `${tag}: room above the data`);

    // reading x: whole, on a vertical grid line, in the middle half of the x range, not near an axis
    const span = view.xMax - params.xMin;
    ok(Number.isInteger(read.readX) && read.readX % view.xStep === 0, `${tag}: reading x ${read.readX} is whole and on a grid line (step ${view.xStep})`);
    ok(read.readX >= params.xMin + 0.25 * span - EPS && read.readX <= params.xMin + 0.75 * span + EPS, `${tag}: reading x ${read.readX} in the middle half of 0..${view.xMax}`);
    ok(read.readX !== h.x, `${tag}: not the answer's x`);
    // half a grid step is accepted, more is not
    const half = view.yStep / 2;
    ok(read.check(String(ry + half * 0.99)) && !read.check(String(ry + half * 1.05)), `${tag}: tolerance is half a grid step`);
  }
}

// ---- the coordinate label sits away from the line ----
const box = [0, 100, 50, 0];
const p = { x: 25, y: 50, box, widthPx: 800, heightPx: 400 };
let pl = labelPlacement({ ...p, ys: [40, 50, 60] }); // rising
ok(pl.dirX === -1 && pl.dirY === 1, "rising line: label above-left");
pl = labelPlacement({ ...p, ys: [60, 50, 40] }); // falling
ok(pl.dirX === 1 && pl.dirY === 1, "falling line: label above-right");
pl = labelPlacement({ ...p, ys: [40, 50, 40] }); // a peak
ok(pl.dirY === 1, "peak: label above");
pl = labelPlacement({ ...p, ys: [60, 50, 60] }); // a valley
ok(pl.dirY === -1, "valley: label below");
// near the left edge there is no room above-left: the other side of the line is used
pl = labelPlacement({ ...p, x: 2, ys: [40, 50, 60] });
ok(pl.dirX === 1 && pl.dirY === -1, "rising line near the left edge: below-right");
pl = labelPlacement({ ...p, x: 48, ys: [60, 50, 40] });
ok(pl.dirX === -1 && pl.dirY === -1, "falling line near the right edge: below-left");
pl = labelPlacement({ ...p, x: 48, y: 98, ys: [40, 98, 99] });
ok(pl.dirY === -1 || pl.dirX === 1, "never off the board");

console.log(`\nAll ${checks} solve-graph layout checks passed.`);
