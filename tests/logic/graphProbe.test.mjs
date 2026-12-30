// Hover/tap coordinate label: what is under the pointer, and how coordinates are rounded.
// Run with `npm test` (or node tests/logic/graphProbe.test.mjs).
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { roundSensibly, probeAt } = await load("js/core/graphProbe.js");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

// ---- hover/tap: what is under the pointer ----
const f = (x) => 2 * x + 10;
const ctx = { sx: 0.1, sy: 0.5, highlight: { x: 40, y: 90 }, points: [{ x: 5, y: 20 }], evaluate: f, xRange: [0, 50], spanX: 50 };
let hit = probeAt({ x: 5.1, y: 20.3 }, ctx);
ok(hit.kind === "point" && hit.x === 5 && hit.y === 20, "near a table point: that point, exact");
hit = probeAt({ x: 40.2, y: 90.2 }, ctx);
ok(hit.kind === "answer", "near the answer point: it keeps its own label (the probe stays hidden)");
hit = probeAt({ x: 12.34, y: f(12.34) + 0.2 }, ctx);
ok(hit.kind === "curve" && hit.x === 12.3 && Math.abs(hit.y - f(12.3)) < 1e-9, "on the line: snapped onto it, x rounded");
ok(probeAt({ x: 12, y: f(12) + 30 }, ctx) === null, "away from everything: nothing");
ok(probeAt({ x: 60, y: f(60) }, ctx) === null, "past the end of the line: nothing");
ok(roundSensibly(3.14159, 5) === 3.14 && roundSensibly(37.46, 50) === 37.5 && roundSensibly(437.6, 500) === 438, "rounding follows the axis size");

console.log(`\nAll ${checks} graph-probe checks passed.`);
