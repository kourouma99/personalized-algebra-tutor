/*
  exponentRules.js — concept plug-in: the three exponent rules, with no graph.

    product    a^m · a^n = a^(m+n)
    quotient   a^m ÷ a^n = a^(m−n)      (m > n)
    power      (a^m)^n   = a^(m·n)

  params: { base, m, n, rule }
    base  2, 3 or 10
    m, n  small whole numbers (the worksheet's Solve step uses bigger ones, picked in code)
    rule  0 = product, 1 = quotient, 2 = power. The validator wants every param to be a
          number, so the rule is stored as an index; storyValues() turns it back into the
          name ("product" | "quotient" | "power"), which picks the story.

  Same interface as the other concepts, so no view or core file needs the rule names.
*/

import exponentRulesFlow from "../../flows/exponentRulesFlow.js";
import { RULES, resultExponent, factors, expressionLatex, writtenOutLatex } from "./exponentMath.js";

const BASES = [2, 3, 10];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick(list) {
  return list[randomInt(0, list.length - 1)];
}

export default {
  id: "exponent-rules",
  name: "Exponent Rules",
  subject: "algebra",
  flow: exponentRulesFlow,
  representations: ["story", "forms", "formula"], // no graph and no table
  formulaTitle: "The rule",
  constraints: {
    bases: BASES,
    exponentRange: [2, 7],
    maxFactors: 12, // keeps the written-out form on one or two lines
  },

  generateParams() {
    let params;
    do {
      params = { base: pick(BASES), m: randomInt(2, 7), n: randomInt(2, 6), rule: randomInt(0, 2) };
    } while (!this.validate(params).valid);
    return params;
  },

  validate(params) {
    const { base, m, n, rule } = params;
    const { bases, exponentRange, maxFactors } = this.constraints;
    const reasons = [];

    if (!bases.includes(base)) reasons.push(`base ${base} is not one of ${bases.join(", ")}`);
    if (![0, 1, 2].includes(rule)) reasons.push(`rule ${rule} must be 0 (product), 1 (quotient) or 2 (power)`);
    for (const [name, value] of [["m", m], ["n", n]]) {
      if (!Number.isInteger(value) || value < exponentRange[0] || value > exponentRange[1]) {
        reasons.push(`${name} = ${value} must be a whole number from ${exponentRange[0]} to ${exponentRange[1]}`);
      }
    }
    if (reasons.length) return { valid: false, reasons };

    // Different exponents, so "m + n" and "m · n" never give the same number (that needs m = n = 2)
    if (m === n) reasons.push("m and n must be different");
    if (rule === 1 && !(m > n)) reasons.push("for the quotient rule, m must be bigger than n");
    if (rule === 0 && m + n > maxFactors - 1) reasons.push(`m + n = ${m + n} is too many factors to write out`);
    if (rule === 2 && (m > 4 || n > 4 || m * n > maxFactors)) reasons.push(`(a^${m})^${n} has too many factors to write out`);

    return { valid: reasons.length === 0, reasons };
  },

  // The base to a power, e.g. evaluate(params, 4) with base 3 is 81
  evaluate(params, x) {
    return params.base ** x;
  },

  formulaText(params) {
    return {
      product: "a^m * a^n = a^(m + n)",
      quotient: "a^m / a^n = a^(m - n)",
      power: "(a^m)^n = a^(m * n)",
    }[RULES[params.rule]];
  },

  formulaLatex(params) {
    return {
      product: "a^{m} \\cdot a^{n} = a^{m+n}",
      quotient: "a^{m} \\div a^{n} = a^{m-n}",
      power: "(a^{m})^{n} = a^{m \\cdot n}",
    }[RULES[params.rule]];
  },

  // For the "forms" card: this example written out, then in exponent form
  forms(params) {
    const { base, m, n, rule } = params;
    const answer = resultExponent(rule, m, n);
    return [
      {
        title: "Written out",
        latex: `${expressionLatex(rule, base, m, n)} = ${writtenOutLatex(rule, base, m, n)} = ${factors(base, answer)}`,
      },
      {
        title: "Exponent form",
        latex: `${expressionLatex(rule, base, m, n)} = ${base}^{${answer}}`,
      },
    ];
  },

  storyValues(params) {
    return { ...params, variant: RULES[params.rule] };
  },

  /*
    Reference cards for the formula helper (js/views/formulaHelper.js):
      "exponent-notation" — what a^n itself means. Always safe, even in Notice:
        it never gives away a rule connecting two powers.
      "rule" — the rule being discovered in Notice/Represent: the general letters-only
        form before that's solved (answered or revealed), this scenario's own numbers
        after. js/flows/exponentRulesFlow.js (helperCards) withholds this card until
        Notice (which now includes Represent) is done, the same point the formula view
        itself is allowed to show the rule, so in practice it is always the solved form.
  */
  formulaCards(params, { solved } = {}) {
    const rule = RULES[params.rule];
    const ruleSentence = {
      product: "Multiplying two powers of the same base: add the exponents.",
      quotient: "Dividing two powers of the same base: subtract the exponents.",
      power: "A power raised to a power: multiply the exponents.",
    }[rule];
    let ruleCard;
    if (solved) {
      const { base, m, n } = params;
      const answer = resultExponent(rule, m, n);
      const combined = { product: `${m} + ${n} = ${answer}`, quotient: `${m} - ${n} = ${answer}`, power: `${m} \\times ${n} = ${answer}` }[rule];
      ruleCard = {
        id: "rule",
        latex: `${expressionLatex(rule, base, m, n)} = ${base}^{${answer}}`,
        sentences: [`${ruleSentence} \\(${combined}\\).`],
      };
    } else {
      const ruleLatex = {
        product: "a^{m} \\cdot a^{n} = a^{m+n}",
        quotient: "a^{m} \\div a^{n} = a^{m-n}",
        power: "(a^{m})^{n} = a^{m \\cdot n}",
      }[rule];
      ruleCard = { id: "rule", latex: ruleLatex, sentences: [ruleSentence] };
    }
    return [
      {
        id: "exponent-notation",
        latex: "a^{n}",
        sentences: [
          "\\(a^n\\) means \\(a\\) multiplied by itself \\(n\\) times.",
          "Example: \\(3^4\\) means \\(3 \\cdot 3 \\cdot 3 \\cdot 3\\).",
        ],
      },
      ruleCard,
    ];
  },
};
