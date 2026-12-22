/*
  linearEquation.js — the first concept plug-in: y = mx + b.

  This is the ONLY place that knows algebra. Everything algebra-specific
  (slope, intercept, how to compute y, how to write the formula) lives here.
  The core (js/core/) and views (js/views/) call these methods without knowing
  what's inside, which is why a physics concept can be added later without
  touching them.

  Registered in core/conceptRegistry.js. Used by main.js and the views.

  ---------------------------------------------------------------------------
  THE CONCEPT INTERFACE (every concept module must export an object like this)
  ---------------------------------------------------------------------------

  export default {
    // A unique id, used by conceptRegistry.getConcept(id).
    id: "linear-equation",

    // Which subject it belongs to (for grouping later).
    subject: "algebra",

    // Which views can display this concept. Views can check this list
    // before rendering (e.g. a concept without "graph" gets no graph).
    representations: ["formula", "table", "graph", "verbal"],

    // Instructor-defined rules that keep the math intact.
    // generateParams() must only produce values inside these limits,
    // and validate() must reject anything outside them.
    constraints: {
      mustBeLinear: true,
      slopeRange: [-10, 10],     // m must be between -10 and 10
      interceptRange: [0, 50],   // b must be between 0 and 50
    },

    // Creates random numbers that obey the constraints.
    // Returns e.g. { m: 3, b: 12, xMin: 0, xMax: 10 }
    generateParams() {},

    // Checks params against the constraints.
    // Returns { valid: true, reasons: [] }
    //      or { valid: false, reasons: ["slope 15 is outside [-10, 10]"] }
    validate(params) {},

    // Computes the output for one input.
    // evaluate({ m: 3, b: 12 }, 2) returns 18
    evaluate(params, x) {},

    // Builds a readable PLAIN-TEXT formula string (for screen readers, logs,
    // and later for describing the math to the AI).
    // formulaText({ m: 3, b: 12 }) returns "y = 3x + 12"
    formulaText(params) {},

    // Builds the same formula in LaTeX, so views/mathRender.js can display it with KaTeX.
    // formulaLatex({ m: 3, b: 12 }) returns "y = 3x + 12"
    // For this concept the text looks identical, but other concepts need LaTeX-only
    // features, e.g. a fraction slope: "y = \\frac{1}{2}x + 3", or "v_0" for a subscript.
    formulaLatex(params) {},
  };
*/

// The guided worksheet for this concept. It lives in js/flows/ so this file stays math-only.
import linearFlow from "../../flows/linearFlow.js";

// Whole number from min to max, both included
function randomInt(min, max){
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// The story's label for x or y, lowercased to fit mid-sentence (e.g. "Games played"
// -> "games played"), or the bare letter if there's no story yet (e.g. a typed-in interest).
function storyLabel(labels, key) {
  const raw = labels?.[key];
  return raw ? raw.charAt(0).toLowerCase() + raw.slice(1) : key;
}

export default {
  id: "linear-equation",
  name: "Linear",
  subject: "algebra",
  flow: linearFlow, // main.js uses the guided step-by-step page when a concept has a flow
  representations: ["formula", "table", "graph", "verbal"],
  constraints: {
    mustBeLinear: true,
    slopeRange: [-10, 10],
    interceptRange: [0, 50],
  },

  generateParams() {
    const [mMin, mMax] = this.constraints.slopeRange;
    const [bMin, bMax] = this.constraints.interceptRange;
    const xMin = 0;
    const xMax = 10;

    // Choose the direction FIRST, 50/50, like exponential does. Picking m freely made
    // only ~17% of lines go down, because falling lines fail validate() more often
    // (y can't go below 0) and every retry re-rolled the direction.
    const goesUp = Math.random() < 0.5;

    let params;
    do {
      const m = goesUp ? randomInt(1, mMax) : randomInt(mMin, -1); // never 0: no flat lines
      const b = randomInt(bMin, bMax);
      params = { m, b, xMin, xMax };
    } while (!this.validate(params).valid); // retry m and b (same direction) until it passes

    return params;
  },

  validate(params) {
    const { m, b, xMin, xMax } = params;
    const [mMin, mMax] = this.constraints.slopeRange;
    const [bMin, bMax] = this.constraints.interceptRange;
    const reasons = [];

    if (!Number.isInteger(m) || m < mMin || m > mMax) {
      reasons.push(`slope ${m} is outside [${mMin}, ${mMax}]`);
    }
    if (!Number.isInteger(b) || b < bMin || b > bMax) {
      reasons.push(`intercept ${b} is outside [${bMin}, ${bMax}]`);
    }
    if (!(xMin < xMax)) {
      reasons.push(`xMin (${xMin}) must be less than xMax (${xMax})`);
    }
    // Scenario rule: y is usually a count or amount, so it shouldn't go negative.
    // For a line, the lowest y is always at one of the two ends.
    const yAtStart = this.evaluate(params, xMin);
    const yAtEnd = this.evaluate(params, xMax);
    if (Math.min(yAtStart, yAtEnd) < 0) {
      reasons.push(`y goes negative on [${xMin}, ${xMax}]`);
    }

    return { valid: reasons.length === 0, reasons };
  },

  evaluate(params, x) {
    return params.m * x + params.b;
  },

  formulaText(params) {
    const { m, b } = params;

    let mPart;
    if (m === 1) mPart = "x";
    else if (m === -1) mPart = "-x";
    else mPart = `${m}x`;

    let bPart = "";
    if (b > 0) bPart = ` + ${b}`;
    else if (b < 0) bPart = ` - ${Math.abs(b)}`; // "y = 3x - 5", not "+ -5"

    return `y = ${mPart}${bPart}`;
  },

    // Extra values for story placeholders, plus which story variant fits the numbers
  storyValues(params) {
    return {
      ...params,
      absM: Math.abs(params.m),
      variant: params.m > 0 ? "increase" : "decrease",
    };
  },

  formulaLatex(params) {
    return this.formulaText(params);
  },

  /*
    Reference card for the formula helper (js/views/formulaHelper.js): the general
    shape before Represent is solved (answered or revealed), the student's own
    equation after — with the story's labels in place of "x" and "y" when there is a
    story. Never the scenario's numbers before Represent (that is what Represent
    itself asks for). Which steps may show it is decided per step in
    js/flows/linearFlow.js (helperCards).
  */
  formulaCards(params, { solved, labels } = {}) {
    if (solved && params) {
      const { m, b } = params;
      const X = storyLabel(labels, "x");
      const Y = storyLabel(labels, "y");
      return [
        {
          id: "linear-form",
          latex: this.formulaLatex(params),
          sentences: [
            `m = ${m} is the slope: how much ${Y} changes each time ${X} goes up by 1.`,
            `b = ${b} is the y-intercept: the value of ${Y} when ${X} is 0.`,
          ],
        },
      ];
    }
    return [
      {
        id: "linear-form",
        latex: "y = mx + b",
        sentences: [
          "m is the slope: how much y changes each time x goes up by 1.",
          "b is the y-intercept: the value of y when x = 0.",
        ],
      },
    ];
  },
};
