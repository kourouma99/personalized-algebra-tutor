/*
  graphScale.js — the numbers behind a graph's axes: the visible area and the grid
  spacing. No drawing and no graphing library here (only views/graph.js draws), so
  flows can use the SAME numbers, e.g. to accept a graph reading within half a grid step.
*/

// Visible area around the data, with 10% padding: [left, top, right, bottom].
// Always shows y = 0.
export function boundingBox(xs, ys) {
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMin = Math.min(0, ...ys), yMax = Math.max(...ys);
  const padX = (xMax - xMin) * 0.1 || 1;
  const padY = (yMax - yMin) * 0.1 || 1;
  return [xMin - padX, yMax + padY, xMax + padX, yMin - padY];
}

// A "nice" grid step (1, 2 or 5 times a power of 10) giving about `lines` grid lines over `span`
export function niceStep(span, lines = 8) {
  const raw = Math.abs(span) / lines || 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) {
    if (m * power >= raw - 1e-12) return m * power;
  }
  return 10 * power;
}

/*
  The wide view that shows the Solve answer: the usual x range, stretched to include a
  highlighted point (e.g. the Solve answer at x = 40), with grid steps for both axes.
  Returns { box, xStep, yStep, xMax } where xMax is how far the line should be drawn.
  Used for the big graph in steps other than Solve (e.g. Explain), where there is no
  reading question to accept within a grid step, so a coarser grid reads more easily.
*/
export function readingView(concept, params, highlight = null) {
  const xMax = Math.max(params.xMax, highlight ? Math.ceil(highlight.x) : params.xMax);
  const xs = [];
  for (let x = params.xMin; x <= xMax; x++) xs.push(x);
  const ys = xs.map((x) => concept.evaluate(params, x));
  if (highlight) {
    xs.push(highlight.x);
    ys.push(highlight.y);
  }
  const box = boundingBox(xs, ys);
  return {
    box,
    xStep: niceStep(box[2] - box[0], 10),
    yStep: niceStep(box[1] - box[3], 8),
    xMax,
  };
}

// How far the Solve graph reaches past the answer point and all plotted data (share of the data's size)
export const SOLVE_MARGIN = 0.15;

/*
  Widens `box` ([left, top, right, bottom]) until `point` is at least `frac` of the box's
  width/height away from every edge (default 10%, bottom included), so the point and its
  coordinate label never touch an edge. Never shrinks the box.
*/
export function keepPointInside(box, point, frac = 0.1) {
  let [left, top, right, bottom] = box;
  for (let i = 0; i < 4; i++) {
    if (point.x - left < frac * (right - left)) left = (point.x - frac * right) / (1 - frac);
    if (right - point.x < frac * (right - left)) right = (point.x - frac * left) / (1 - frac);
    if (point.y - bottom < frac * (top - bottom)) bottom = (point.y - frac * top) / (1 - frac);
    if (top - point.y < frac * (top - bottom)) top = (point.y - frac * bottom) / (1 - frac);
  }
  return [left, top, right, bottom];
}

/*
  The ONE graph used in Solve (views/graph.js renderReadingGraph): the usual x range,
  stretched to include the highlighted answer (e.g. x up to 11) exactly like readingView,
  but with a FINER grid (about 20 lines across, 15 up) so the graph-reading question's
  tolerance (half this yStep) stays precise even though the answer point is also shown.
  Returns { box, xStep, yStep, xMax }.
*/
export function solveGraphView(concept, params, highlight = null) {
  const xMax = Math.max(params.xMax, highlight ? Math.ceil(highlight.x) : params.xMax);
  const xs = [];
  for (let x = params.xMin; x <= xMax; x++) xs.push(x);
  const ys = xs.map((x) => concept.evaluate(params, x));
  if (highlight) {
    xs.push(highlight.x);
    ys.push(highlight.y);
  }
  // The data: the whole x range drawn, the answer point, and y = 0
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(0, ...ys), y1 = Math.max(...ys);
  const spanX = x1 - x0 || 1, spanY = y1 - y0 || 1;
  // Grid steps first (about 20 lines across, 15 up, over the data plus its margins) ...
  const xStep = Math.max(1, niceStep(spanX * (1 + 2 * SOLVE_MARGIN), 20)); // x counts things (days, games): no 0.5 marks
  const yStep = niceStep(spanY * (1 + 2 * SOLVE_MARGIN), 15);
  // ... then every edge sits 15% of the data past it, rounded OUT to a grid line
  let box = [
    Math.floor((x0 - SOLVE_MARGIN * spanX) / xStep + 1e-9) * xStep,
    Math.ceil((y1 + SOLVE_MARGIN * spanY) / yStep - 1e-9) * yStep,
    Math.ceil((x1 + SOLVE_MARGIN * spanX) / xStep - 1e-9) * xStep,
    Math.floor((y0 - SOLVE_MARGIN * spanY) / yStep + 1e-9) * yStep,
  ];
  if (highlight) box = keepPointInside(box, highlight); // safety net: 10% from every edge
  // All data non-negative: the axes START at 0 (no empty strip below y = 0 or left of x = 0)
  if (x0 >= 0) box[0] = 0;
  if (y0 >= 0) box[3] = 0;
  return { box, xStep, yStep, xMax };
}
