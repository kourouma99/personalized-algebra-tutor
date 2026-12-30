/*
  graphProbe.js — the numbers behind a graph's coordinate labels. No drawing and no
  graphing library here (only views/graph.js draws), so all of it can be tested in Node.

    roundSensibly(v, span)  rounds a coordinate to a precision that suits the axis
    formatPoint(x, y)       "(3, 16.5)"
    probeAt(...)            what is under the pointer: the answer point, a table point,
                            or a spot on the curve (snapped onto the curve)
    labelPlacement(...)     which side of a point its label goes on, away from the line
*/

// Digits that make sense for an axis about `span` long: 2 for a span of 5, 1 for 50, 0 for 500
export function roundSensibly(v, span) {
  const digits = Math.max(0, Math.min(3, 2 - Math.floor(Math.log10(Math.abs(span) || 1))));
  return Number(v.toFixed(digits));
}

// "16.43" instead of "16.428571428571427"; whole numbers stay as they are
export function formatNumber(v) {
  return String(Number(v.toFixed(2)));
}

export function formatPoint(x, y) {
  return `(${formatNumber(x)}, ${formatNumber(y)})`;
}

/*
  What is under the pointer? `pointer` is { x, y } in graph units; sx and sy are graph
  units per screen pixel (so distances can be judged in pixels).
    highlight   { x, y } the Solve answer point (it has its own permanent label), or null
    points      the table points [{ x, y }, ...]
    evaluate    x -> y of the curve; xRange [from, to] is where the curve is drawn
  Returns null, or { kind: "answer" | "point" | "curve", x, y }. A curve hit is snapped
  onto the curve at an x rounded to a sensible precision.
*/
export function probeAt(pointer, { sx, sy, highlight = null, points = [], evaluate, xRange, spanX, hitPx = 14 }) {
  const px = (p) => Math.hypot((p.x - pointer.x) / sx, (p.y - pointer.y) / sy);
  if (highlight && px(highlight) <= hitPx) return { kind: "answer", x: highlight.x, y: highlight.y };

  let best = null;
  for (const p of points) {
    const d = px(p);
    if (d <= hitPx && (!best || d < best.d)) best = { d, x: p.x, y: p.y };
  }
  if (best) return { kind: "point", x: best.x, y: best.y };

  if (evaluate && pointer.x >= xRange[0] && pointer.x <= xRange[1]) {
    const x = Math.min(xRange[1], Math.max(xRange[0], roundSensibly(pointer.x, spanX)));
    const y = evaluate(x);
    if (Math.abs(y - pointer.y) / sy <= hitPx) return { kind: "curve", x, y };
  }
  return null;
}

/*
  Where a point's label goes so it never lies across the line. `ys` = [yLeft, y, yRight]
  of the curve just left of, at, and just right of the point:
    rising   -> above-left (the line is below-left of the point), else below-right
    falling  -> above-right,                                       else below-left
    a peak   -> above (left, else right);  a valley -> below (left, else right)
  Choices that would run off the board are skipped (needs widthPx / heightPx, the board's
  size in pixels; without them the first choice is used); if none fits, a corner that
  stays on the board is used even if it touches the line.
  Returns { dirX, dirY, anchorX, anchorY } with dirX +1 = label to the right of the point,
  dirY +1 = above it.
*/
export function labelPlacement({ x, y, ys, box, widthPx, heightPx, labelPx = 90, gapPx = 10, heightLabelPx = 34 }) {
  const [yL, yM, yR] = ys;
  let options;
  if (yL <= yM && yM <= yR) options = [[-1, 1], [1, -1]]; // rising
  else if (yL >= yM && yM >= yR) options = [[1, 1], [-1, -1]]; // falling
  else if (yL < yM && yR < yM) options = [[-1, 1], [1, 1]]; // a peak
  else options = [[-1, -1], [1, -1]]; // a valley

  // last resorts: the other two corners (they may touch the line, but stay on the board)
  for (const o of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) if (!options.some((q) => q[0] === o[0] && q[1] === o[1])) options.push(o);
  const [left, top, right, bottom] = box;
  let chosen = options[0];
  if (widthPx > 0 && heightPx > 0) {
    const fromLeft = ((x - left) / (right - left)) * widthPx;
    const fromBottom = ((y - bottom) / (top - bottom)) * heightPx;
    const fits = ([dx, dy]) =>
      (dx < 0 ? fromLeft : widthPx - fromLeft) >= labelPx + gapPx && (dy > 0 ? heightPx - fromBottom : fromBottom) >= heightLabelPx;
    chosen = options.find(fits) ?? options[0];
  }
  const [dirX, dirY] = chosen;
  return { dirX, dirY, anchorX: dirX < 0 ? "right" : "left", anchorY: dirY > 0 ? "bottom" : "top" };
}
