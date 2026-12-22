/*
  flowHelpers.js — small building blocks shared by every flow (linearFlow.js,
  exponentialFlow.js, ...). No math about any one concept lives here, and no DOM,
  so everything can be tested in Node.
*/

import { parseNumber, numbersMatch } from "../core/answerCheck.js";
import { solveGraphView } from "../core/graphScale.js";
// Re-exported as `fill`: the same placeholder syntax as views/scenario.js's
// fillPlaceholders (including {key:singular|plural}), for text a flow fills in itself
// (e.g. a reverseQuestion with a target the flow picked).
import { fillPlaceholders } from "../core/textFill.js";
export { fillPlaceholders as fill };

// Fisher–Yates shuffle that uses the given random function, returns a new array
export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// "Games played" -> "games played", so labels fit inside a sentence
export function lower(text) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

// check() for a number box: null if unreadable (not counted), else right/wrong
export function numberCheck(answer, tolerance) {
  return (raw) => {
    const value = parseNumber(raw);
    return value === null ? null : numbersMatch(value, answer, tolerance);
  };
}

// Multiple choice, options shuffled once (so Back/Next keep the same order)
export function choiceItem({ id, prompt, options, correctKey, hints, rng }) {
  const correct = options.find((o) => o.key === correctKey);
  return {
    id,
    type: "choice",
    prompt,
    options: shuffle(options, rng),
    check: (key) => key === correctKey,
    answerText: correct.text,
    hints,
  };
}

// A number box. `answer` is kept so later steps can show it (e.g. the reference table).
export function numberItem({ id, prompt, answer, hints, answerText, tolerance, ...rest }) {
  return {
    id,
    type: "number",
    prompt,
    answer,
    check: numberCheck(answer, tolerance),
    answerText: answerText ?? `\\(${answer}\\)`,
    hints,
    ...rest,
  };
}

/*
  A fill-in-the-blank sentence with several numeric boxes ("pair" type, generalized to
  any number of blanks): `parts` is the short math fragment before each box (e.g.
  ["m =", "+", "="]), `after` (optional) is text after the last box. Every box is
  compared, in order, to `answers`. Unreadable unless every box is a number (not counted).
  `partLabels` names each box for screen readers; without it, boxes are "Answer 1", "Answer 2", ...
*/
export function pairItem({ id, prompt, parts, after, answers, hints, tolerance, partLabels, ...rest }) {
  return {
    id,
    type: "pair",
    prompt,
    parts,
    after,
    partLabels: partLabels ?? answers.map((_, i) => `Answer ${i + 1}`),
    check: (raw) => {
      const values = (raw ?? []).map(parseNumber);
      if (values.length !== answers.length || values.some((v) => v === null)) return null;
      return values.every((v, i) => numbersMatch(v, answers[i], tolerance));
    },
    autoAnswer: answers.map(String), // dev mode only
    answerText: answers.map((a) => `\\(${a}\\)`).join(", "),
    hints,
    ...rest,
  };
}

// The known row closest to x (ties go to the smaller x). Rows are { x, y }.
export function nearestRow(rows, x) {
  let best = null;
  for (const row of rows) {
    if (row.x === x) continue;
    const distance = Math.abs(row.x - x);
    if (!best || distance < Math.abs(best.x - x) || (distance === Math.abs(best.x - x) && row.x < best.x)) {
      best = row;
    }
  }
  return best;
}

/*
  For a table hint: the row the student can already see that is closest to x
  (the given rows plus cells already solved), and how far away it is.
  cells: [{ x, id }] for the table's blank cells; solved(id) says if one is done.
*/
export function nearestKnown(x, givenRows, cells, y, solved) {
  const known = [
    ...givenRows,
    ...cells.filter((c) => c.x !== x && solved(c.id)).map((c) => ({ x: c.x, y: y(c.x) })),
  ];
  const from = nearestRow(known, x);
  const dx = x - from.x;
  return { from, dx, steps: Math.abs(dx), dir: dx > 0 ? "up" : "down" };
}

const short = (v) => String(Number(v.toFixed(2))); // 16.428571 -> "16.43", 20 -> "20"

/*
  "Read the graph" question, asked in Solve right after the equation answer. There is
  ONE graph in Solve (item.readingGraph, drawn by views/graph.js renderReadingGraph):
  it shows the answer's point highlighted in orange, with axes stretched to fit it and
  a grid fine enough that the reading tolerance (half a grid step) stays precise. The
  student reads y at readX, a small x inside the normal range, not the highlighted one.
*/
export function graphReadItem({ concept, params, readX, highlight }) {
  const { yStep } = solveGraphView(concept, params, highlight);
  const answer = concept.evaluate(params, readX);
  const half = yStep / 2;
  const lo = Math.floor(answer / yStep + 1e-9) * yStep;
  const onLine = Math.abs(answer - lo) < 1e-9;
  return numberItem({
    id: "solve-read",
    prompt: `Your answer is the orange point on the graph. About how much is \\(y\\) when \\(x = ${short(readX)}\\)?`,
    readingGraph: { params, highlight }, // the view draws the one graph: curve + the orange answer point
    answer,
    tolerance: half + 1e-9,
    answerText: `about \\(${short(answer)}\\) (anything from ${short(answer - half)} to ${short(answer + half)} is fine)`,
    autoAnswer: short(answer), // dev mode only
    readX,
    yStep,
    hints: [
      `Find \\(x = ${short(readX)}\\) on the bottom axis, go straight up to the line, then across to the \\(y\\)-axis.`,
      `The grid lines on the \\(y\\)-axis are ${short(yStep)} apart. At \\(x = ${short(readX)}\\) the line is ` +
        (onLine ? `right on the grid line \\(y = ${short(lo)}\\).` : `between \\(y = ${short(lo)}\\) and \\(y = ${short(lo + yStep)}\\).`),
    ],
  });
}

// Whole numbers from lo to hi, both included
export function range(lo, hi) {
  return Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);
}
