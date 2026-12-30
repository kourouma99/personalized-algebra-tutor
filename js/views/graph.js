/*
  graph.js — draws graphs and number lines. The ONLY file allowed to talk to
  the graphing library (JSXGraph for now).

  GENERIC view: it gets its points the same way table.js does (by calling
  concept.evaluate for each x), so the graph always matches the table.
  It never knows the formula is y = mx + b. JSXGraph only DRAWS the numbers
  our code computed; it never computes them from an equation.

  Swapping libraries later (e.g. back to Desmos):
    The rest of the app only calls the exported functions below:
      initGraphing(), renderGraph(state, labels, { highlight }), renderNumberLine(state, labels),
      renderMiniGraphs(elementIds, concept, paramsList), renderReadingGraph(elementId, concept, params, highlight),
      clearMiniGraphs()
    Keep those names and arguments the same, change what's inside them,
    and update `provider` in js/config.js. No other file needs to change.

  JSXGraph is loaded in index.html with a normal <script> tag, so it's available
  here as the global variable `JXG` (no import needed).

  Reads `provider` from js/config.js. Draws into #graph-surface and
  #number-line-surface in index.html.
*/

import { config } from "../config.js";

// ---------------------------------------------------------------------------
// SETUP: checking that the graphing library is available
// ---------------------------------------------------------------------------

// Checks that the library chosen in config.js has loaded.
// main.js must call this ONCE, with `await`, before the first renderGraph().
// If it fails (e.g. offline, CDN blocked), main.js should catch the error and keep
// the rest of the app working without a graph.
// It is `async` so a future library that must be loaded on demand (like Desmos,
// which needs an API key in its script URL) can keep the same function signature.
export async function initGraphing() {
  if (config.graphing.provider === "jsxgraph") {
    if (!window.JXG) {
      throw new Error("JSXGraph did not load. Check the JSXGraph <script> tag in index.html.");
    }
  } else {
    throw new Error(`Unknown graphing provider "${config.graphing.provider}" in js/config.js.`);
  }
}



import { makePoints } from "./table.js"; // the same points the table shows
import { boundingBox, readingView, solveGraphView } from "../core/graphScale.js"; // axes numbers, shared with flows
import { formatNumber, formatPoint, labelPlacement, probeAt } from "../core/graphProbe.js"; // coordinate labels

let graphBoard = null;
let numberLineBoard = null;

function boardOptionsFor(interactive) {
  return {
    axis: true,
    showCopyright: false,
    showInfobox: false,                                  // only our own hover labels show coordinates
    showNavigation: interactive,                         // zoom +/- buttons
    pan: { enabled: interactive, needShift: false },     // drag without holding Shift
    zoom: { enabled: interactive, wheel: true, needShift: false },
    // Top-right instead of JSXGraph's default bottom-right, which sits right on top
    // of the x-axis and its numbers (and often the graph's data, e.g. an answer point
    // near the x-axis). JSXGraph's navbar option only ever applies right/bottom inline
    // (never top), so cancelling bottom here and setting top is done in CSS instead
    // (.JXG_navigation in css/components.css).
    navbar: { bottom: "auto", right: "6px" },
  };
}

// Colours come from the CSS variables in css/base.css, so graphs match the page.
// The second value is used if the stylesheet isn't there (e.g. tests in Node).
function themeColor(name, fallback) {
  const style = window.getComputedStyle?.(document.documentElement);
  return style?.getPropertyValue(name).trim() || fallback;
}
const textColor = () => themeColor("--color-text", "#1f2a44");
const mutedColor = () => themeColor("--color-muted", "#333c57");
const inkColor = () => themeColor("--color-ink", "#2b4a9b");
const pointColor = () => themeColor("--color-ink-light", "#4c6cc0");
const hoverColor = () => themeColor("--color-ink-dark", "#1e3a8a");
const answerColor = () => themeColor("--color-orange", "#a8480a"); // the student's answer

// Both axes in the notebook colours. extra (optional): { x, y } attributes to add, e.g. gridTicks
function themedAxes(extra = {}) {
  const axis = (more = {}) => ({
    strokeColor: mutedColor(),
    highlightStrokeColor: mutedColor(),
    ticks: { strokeColor: inkColor(), label: { strokeColor: textColor() }, ...more.ticks },
  });
  return { x: axis(extra.x), y: axis(extra.y) };
}

// The look of every curve (a straight line is drawn as a curve too)
function curveStyle() {
  return { strokeWidth: 2.5, strokeColor: inkColor(), highlightStrokeColor: hoverColor() };
}

// Table points: they grow and darken under the pointer; their coordinates are shown by the
// graph's ONE coordinate label (attachProbe), so a point never gets a second label of its own.
const POINT_SIZE = 2;
const HOVER_SIZE = 5;

function addTablePoint(board, p) {
  const HOVER_COLOR = hoverColor();
  const point = board.create("point", [p.x, p.y], {
    fixed: true,
    name: "",
    size: POINT_SIZE,
    fillColor: pointColor(),
    strokeColor: pointColor(),
    highlightFillColor: HOVER_COLOR,
    highlightStrokeColor: HOVER_COLOR,
    highlightFillOpacity: 1,
    highlightStrokeOpacity: 1,
  });
  point.on("over", () => point.setAttribute({ size: HOVER_SIZE }));
  point.on("out", () => point.setAttribute({ size: POINT_SIZE }));
  return point;
}

// y of the curve just left of, at, and just right of x: which way the line runs through the point
function neighbours(concept, params, x, spanX) {
  const d = spanX * 0.02;
  return [concept.evaluate(params, x - d), concept.evaluate(params, x), concept.evaluate(params, x + d)];
}

/*
  Marks the Solve answer in orange, permanently, with its coordinates. Used by both
  the big graph (renderGraph, e.g. Explain) and the one graph in Solve (renderReadingGraph).

  The label has no background box. JSXGraph draws text as an absolutely-positioned HTML
  <div> OUTSIDE the SVG entirely, with its own z-index — a sibling of the SVG, not part
  of it — so there is no "layer" setting that can put the SVG's curve above it; a solid
  background there always wins and can cover the last stretch of the line as it
  approaches the point (worst when the point sits near an edge, e.g. a reverse question
  landing on y = 0: the line looked like it stopped short, when it was only hidden under
  the label). A white text-shadow halo keeps the coordinates readable over the grid
  without ever painting over the line.
*/
function addAnswerHighlight(board, highlight, box, { concept, params, widthPx, heightPx } = {}) {
  const [left, top, right, bottom] = box;
  // The label goes on the side AWAY from the line (above-left of a rising line, above-right of a
  // falling one), and on the other side if the first would run off the board.
  const place = labelPlacement({
    x: highlight.x,
    y: highlight.y,
    ys: concept ? neighbours(concept, params, highlight.x, right - left) : [0, 0, 1],
    box,
    widthPx,
    heightPx,
  });
  board.create("point", [highlight.x, highlight.y], {
    fixed: true,
    size: 6,
    fillColor: answerColor(),
    strokeColor: answerColor(),
    highlight: false,
    name: formatPoint(highlight.x, highlight.y),
    withLabel: true,
    label: {
      fontSize: 14,
      strokeColor: answerColor(),
      anchorX: place.anchorX,
      anchorY: place.anchorY,
      offset: [place.dirX * 10, place.dirY * 12],
      cssStyle: "font-weight: 700; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 5px #fff;",
    },
  });
}

/*
  The graph's ONE coordinate label. Hovering (mouse) or tapping (touch) the curve, a table
  point or the answer point shows "(x, y)" for that spot:
    - a curve spot is snapped onto the line, x rounded to a sensible precision;
    - a table point shows its exact values;
    - the answer point already has its own permanent label, so the probe stays hidden there
      (that is how a coordinate never appears twice).
  The label goes on the side away from the line, like the answer label. showInfobox stays
  off (boardOptionsFor); this is our own label. NOT attached to the graph-reading question
  in Solve (renderReadingGraph), where it would hand over the answer.
*/
function attachProbe(board, container, { concept, params, points, highlight, box, xRange }) {
  if (!container?.addEventListener) return;
  const dot = board.create("point", [box[0], box[3]], {
    visible: false, fixed: true, name: "", size: 4, highlight: false,
    fillColor: hoverColor(), strokeColor: hoverColor(),
  });
  const label = board.create("text", [box[0], box[3], ""], {
    visible: false, fixed: true, highlight: false, fontSize: 14, strokeColor: hoverColor(),
    cssStyle: "font-weight: 700; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 5px #fff;",
  });
  const hide = () => {
    dot.setAttribute({ visible: false });
    label.setAttribute({ visible: false });
  };

  const onPointer = (event) => {
    const rect = container.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0) || !board.getBoundingBox) return;
    const [left, top, right, bottom] = board.getBoundingBox(); // current view (the graph may be panned or zoomed)
    const pointer = {
      x: left + ((event.clientX - rect.left) / rect.width) * (right - left),
      y: top - ((event.clientY - rect.top) / rect.height) * (top - bottom),
    };
    const sx = (right - left) / rect.width;
    const sy = (top - bottom) / rect.height;
    const hit = probeAt(pointer, {
      sx, sy, highlight, points, xRange,
      evaluate: (x) => concept.evaluate(params, x),
      spanX: right - left,
    });
    if (!hit || hit.kind === "answer") return hide();

    const place = labelPlacement({
      x: hit.x, y: hit.y,
      ys: neighbours(concept, params, hit.x, right - left),
      box: [left, top, right, bottom],
      widthPx: rect.width, heightPx: rect.height,
    });
    const text = hit.kind === "curve" ? `(${formatNumber(hit.x)}, ${formatNumber(Number(hit.y.toPrecision(4)))})` : formatPoint(hit.x, hit.y);
    label.setText(text);
    label.setAttribute({ anchorX: place.anchorX, anchorY: place.anchorY, visible: true });
    label.setPosition(JXG.COORDS_BY_USER, [hit.x + place.dirX * 10 * sx, hit.y + place.dirY * 12 * sy]);
    dot.setPosition(JXG.COORDS_BY_USER, [hit.x, hit.y]);
    dot.setAttribute({ visible: hit.kind === "curve" }); // a table point is already drawn
    board.update();
  };
  container.addEventListener("pointermove", onPointer);
  container.addEventListener("pointerdown", onPointer); // a tap on a touch screen
  container.addEventListener("pointerleave", hide);
}

// 101 points from xMin to xMax, every y computed by concept.evaluate
function sampleCurve(concept, params, steps = 100) {
  const xs = [];
  const ys = [];
  for (let i = 0; i <= steps; i++) {
    const x = params.xMin + ((params.xMax - params.xMin) * i) / steps;
    xs.push(x);
    ys.push(concept.evaluate(params, x));
  }
  return { xs, ys };
}

// ---------------------------------------------------------------------------
// Small graphs for "Which graph matches?" questions (used by views/flowView.js)
// ---------------------------------------------------------------------------

let miniBoards = [];

// Frees every small graph. Call before the elements they live in are removed.
export function clearMiniGraphs() {
  if (window.JXG) for (const board of miniBoards) JXG.JSXGraph.freeBoard(board);
  miniBoards = [];
}

/*
  The y-axis numbers sit LEFT of the axis. On a narrow graph the usual margin is only
  a few pixels, which cut off the minus sign ("−100" read as "100"). This widens the
  left side of the box until the longest number fits. Sizes are in screen pixels.
*/
function roomForYLabels([left, top, right, bottom], widthPx) {
  const chars = Math.max(...[top, bottom].map((v) => String(Math.trunc(v)).length));
  const needed = 14 + 8 * chars; // gap to the axis + about 8px per character
  if (!(widthPx > 2 * needed)) return [left, top, right, bottom]; // no layout (tests)
  // the axis is at x = 0, so it is `needed` pixels from the edge when left is this
  const leftForLabels = (-needed * right) / (widthPx - needed);
  return [Math.min(left, leftForLabels), top, right, bottom];
}

// Our graphs start at x = 0, so the margin left of the y-axis needs no x numbers of
// its own (on a narrow screen a "−0.5" there is cut off at the edge)
const noNegativeLabels = {
  ticks: {
    generateLabelText(tick, zero, value) {
      return tick.usrCoords[1] < 0 ? "" : JXG.Ticks.prototype.generateLabelText.call(this, tick, zero, value);
    },
  },
};

/*
  Draws one small graph per entry, all with the SAME axes so they can be compared.
  elementIds[i] is the id of an empty element already on the page; paramsList[i]
  are the concept params for that graph (or { concept, params } for another curve). Only a line and the axes are drawn:
  no labels, no points, nothing that names the equation.
  fitList (optional): the params the shared axes are sized to. Lines outside
  that area are simply cut off at the edge. Defaults to all of paramsList.
  Returns the shared bounding box [left, top, right, bottom] (handy for tests).
*/
export function renderMiniGraphs(elementIds, concept, paramsList, fitList = paramsList) {
  // An entry can also be { concept, params } to draw a different kind of curve
  // (e.g. a straight-line look-alike among exponential options)
  const sample = (entry) =>
    entry && entry.concept && entry.params ? sampleCurve(entry.concept, entry.params) : sampleCurve(concept, entry);
  const curves = paramsList.map(sample);
  const fit = fitList.map(sample);
  const fitted = boundingBox(fit.flatMap((c) => c.xs), fit.flatMap((c) => c.ys));
  // all the small graphs are the same width, so the first one decides for all
  const box = roomForYLabels(fitted, document.getElementById(elementIds[0])?.clientWidth);

  elementIds.forEach((id, i) => {
    const element = document.getElementById(id);
    if (!element) return;
    if (!window.JXG) {
      element.textContent = "Graph unavailable.";
      return;
    }
    const defaultAxes = themedAxes({ x: noNegativeLabels });
    const board = JXG.JSXGraph.initBoard(id, { ...boardOptionsFor(false), boundingbox: box, defaultAxes });
    board.create("curve", [curves[i].xs, curves[i].ys], { ...curveStyle(), highlight: false });
    miniBoards.push(board);
  });
  return box;
}

// Axis ticks that run across the whole graph (grid lines) at a fixed step
function gridTicks(step) {
  return { ticks: { ticksDistance: step, insertTicks: false, minorTicks: 0, majorHeight: -1, strokeOpacity: 0.25 } };
}

/*
  The ONE graph in Solve (drawn inside the graph-reading question by views/flowView.js):
  the line over the concept's normal x range, stretched to fit the highlighted answer
  (e.g. x up to 11), on the fine grid of core/graphScale.js solveGraphView — the same
  yStep the flow uses for the reading tolerance. Not interactive (no pan/zoom, no nav
  buttons): the fine grid and the answer point are meant to be read, not explored, and
  the nav buttons would otherwise sit on top of the answer point's label in a corner.
  Freed by clearMiniGraphs(). Returns the view ({ box, xStep, yStep, xMax }) for tests.
*/
export function renderReadingGraph(elementId, concept, params, highlight = null) {
  const view = solveGraphView(concept, params, highlight);
  const element = document.getElementById(elementId);
  if (!element) return view;
  if (!window.JXG) {
    element.textContent = "Graph unavailable.";
    return view;
  }
  const box = roomForNumbers(view.box, element);
  const board = JXG.JSXGraph.initBoard(elementId, {
    ...boardOptionsFor(false),
    boundingbox: box,
    defaultAxes: fitAxes({ x: gridTicks(view.xStep), y: gridTicks(view.yStep) }, element.clientWidth, false),
  });
  const curveParams = { ...params, xMax: view.xMax };
  const curve = sampleCurve(concept, curveParams, 200);
  board.create("curve", [curve.xs, curve.ys], { ...curveStyle(), highlight: false });
  if (highlight) addAnswerHighlight(board, highlight, box, { concept, params: curveParams, widthPx: element.clientWidth, heightPx: element.clientHeight });
  // (no coordinate probe here: hovering must not reveal the answer to the reading question)
  miniBoards.push(board);
  return view;
}

/*
  When the axes start at 0 (solveGraphView), the numbers beside them need a little room
  OUTSIDE the data: left of the y-axis and below the x-axis, a few pixels' worth. This is only
  room for the numbers; the data itself still starts at 0.
*/
function roomForNumbers(box, element) {
  const w = element.clientWidth, h = element.clientHeight;
  let [left, top, right, bottom] = box;
  if (!(w > 0 && h > 0)) return box;
  if (bottom >= 0) {
    const share = 26 / h; // 26 px for the x numbers
    bottom -= (share / (1 - share)) * (top - bottom);
  }
  return roomForYLabels([left, top, right, bottom], w);
}

/*
  The axis names are plain page text above (y) and below (x) the big graph, so they
  can never cover the axis numbers, however narrow the screen is.
*/
function showAxisName(surface, axis, name) {
  const className = `axis-name axis-name-${axis}`;
  let node = surface.parentNode.querySelector(`.axis-name-${axis}`);
  if (!node) {
    node = document.createElement("p");
    node.className = className;
    if (axis === "y") surface.before(node);
    else surface.after(node);
  }
  node.textContent = name ? (axis === "y" ? `↑ ${name}` : `${name} →`) : "";
  node.hidden = !name;
}

// Below this width (phones) a graph's left margin may be too small for its numbers
const NARROW_PX = 500;
const fitNarrow = (box, widthPx) => (widthPx < NARROW_PX ? roomForYLabels(box, widthPx) : box);

// Axis settings for a big or zoomed graph. On phones, a graph that can't be dragged
// also leaves out the negative x numbers.
function fitAxes({ x, y } = {}, widthPx, interactive = false) {
  const hide = widthPx < NARROW_PX && !interactive;
  return themedAxes({ x: hide ? { ticks: { ...x?.ticks, ...noNegativeLabels.ticks } } : x, y });
}

/*
  options.highlight = { x, y }: mark that point (e.g. the Solve answer) in orange with its
  coordinates, and switch to the wide view from core/graphScale.js readingView: the x
  range is stretched to include the point, with grid lines. Used in steps other than
  Solve (e.g. Explain); Solve has its own graph instead (renderReadingGraph).
*/
export function renderGraph(state, labels, options = {}) {
  const surface = document.getElementById("graph-surface");
  if (!surface || !state.concept || !state.params) return;

  if (!window.JXG) {
    surface.textContent = "Graph unavailable (the graphing library didn't load).";
    return;
  }

  const { highlight = null } = options;
  const points = makePoints(state.concept, state.params);
  const view = highlight ? readingView(state.concept, state.params, highlight) : null;
  const fitted = view ? view.box : boundingBox(points.map((p) => p.x), points.map((p) => p.y));
  // before measuring: the names take some of the card's space
  showAxisName(surface, "y", labels?.y);
  showAxisName(surface, "x", labels?.x);
  const [left, top, right, bottom] = fitNarrow(fitted, surface.clientWidth);

  if (graphBoard) JXG.JSXGraph.freeBoard(graphBoard); // clear the old graph
  graphBoard = JXG.JSXGraph.initBoard("graph-surface", {
    ...boardOptionsFor(state.graphInteractive),
    boundingbox: [left, top, right, bottom],
    defaultAxes: fitAxes(
      view ? { x: gridTicks(view.xStep), y: gridTicks(view.yStep) } : {},
      surface.clientWidth,
      state.graphInteractive
    ),
  });

  // Smooth line: sample many x values between the table points. Still computed by
  // OUR evaluate(), not by JSXGraph from an equation. Drawn further out when a
  // highlighted point lies past the table (e.g. x = 40).
  const curveParams = view ? { ...state.params, xMax: view.xMax } : state.params;
  const curve = sampleCurve(state.concept, curveParams, view ? 400 : 100);
  graphBoard.create("curve", [curve.xs, curve.ys], curveStyle());

  // The highlighted answer point already shows its own coordinates, permanently.
  // Skip a regular hover point at the same spot: hovering it there would pop up a
  // SECOND coordinate label stacked right on top of the highlight's, doubling it.
  for (const p of points) {
    if (highlight && p.x === highlight.x && p.y === highlight.y) continue;
    addTablePoint(graphBoard, p);
  }

  if (highlight) {
    addAnswerHighlight(graphBoard, highlight, [left, top, right, bottom], {
      concept: state.concept, params: curveParams, widthPx: surface.clientWidth, heightPx: surface.clientHeight,
    });
  }

  // One coordinate label for hover/tap on the line, the table points and the answer point
  attachProbe(graphBoard, surface, {
    concept: state.concept,
    params: curveParams,
    points: points.filter((p) => !(highlight && p.x === highlight.x && p.y === highlight.y)),
    highlight,
    box: [left, top, right, bottom],
    xRange: [curveParams.xMin, curveParams.xMax],
  });
}

export function renderNumberLine(state, labels) {
  const section = document.getElementById("number-line");
  if (!section) return;

  const wanted = state.concept?.representations.includes("number-line");
  section.hidden = !wanted;
  if (!wanted || !state.params || !window.JXG) return;

  // Placeholder: marks the y-values. Concepts like inequalities will supply their own values later.
  const values = makePoints(state.concept, state.params).map((p) => p.y);
  const [left, , right] = boundingBox(values, [0]);

  if (numberLineBoard) JXG.JSXGraph.freeBoard(numberLineBoard);
  numberLineBoard = JXG.JSXGraph.initBoard("number-line-surface", {
    ...boardOptionsFor(false),
    axis: false,
    boundingbox: [left, 1, right, -1],
  });

  numberLineBoard.create("axis", [[0, 0], [1, 0]], themedAxes().x);
  for (const v of values) {
    numberLineBoard.create("point", [v, 0], { fixed: true, name: "", size: 2, fillColor: pointColor(), strokeColor: pointColor() });
  }
}