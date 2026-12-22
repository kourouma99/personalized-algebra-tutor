/*
  exponentRulesFlow.js — the guided worksheet for "Exponent Rules" (no graph).

  Same engine and rules as the other flows: every correct answer is computed in code
  (exponentMath.js), hints come on request, steps can be skipped, typed answers can be
  re-answered, and everything is logged.

  The story (one of three, by rule) is about growth or undoing:
    product   a^m · a^n = a^(m+n)   a growth happens for m steps, then for n more
    quotient  a^m ÷ a^n = a^(m−n)   start with a^m, divide by a, n times
    power     (a^m)^n   = a^(m·n)   an m-step growth happens n times in a row

  Steps: 5 of core/sequence.js's 6, since Represent is merged into the bottom of Notice
  (same small-chunk reveal: the rule question appears once the table is done).
    1. Explore — predict the total change; then a "two separate amounts" prediction
    2. Notice  — a table of small examples: count the factors, write the exponent;
                 then "what do you do to the exponents?"; then (Represent, merged in)
                 type the general rule, and pick the true statement (misconceptions)
    3. Solve   — a big case, then a reverse case (a missing exponent on the left)
    4. Explain — why does the rule work? why can't a SUM be combined?
    5. Transfer — variables, no story: x^3·x^5, x^9÷x^4, (x^2)^3, x^4÷x^4, x^2÷x^5,
                  x^3 + x^5 (cannot be combined), x^3 + x^3 = 2x^3

  The sum trap: x^m + x^n is NOT x^(m+n). Exponents are added only when two powers
  are MULTIPLIED (one process repeated); adding two separate amounts is different.

  context (from main.js): { scenario, values } — see linearFlow.js. The scenario may
  have a `contrast` story (two separate amounts added); there is a plain fallback.
*/

import { choiceItem, numberItem, pairItem, fill, shuffle, range } from "./flowHelpers.js";
import { ruleName, resultExponent, expressionLatex, writtenOutLatex } from "../concepts/algebra/exponentMath.js";

// Small examples for the Notice table: [base, m, n]. m ≠ n, and never m = n = 2,
// so adding and multiplying the exponents never look the same.
const SAMPLES = {
  product: [[2, 2, 3], [3, 3, 2], [2, 4, 3], [10, 2, 4]],
  quotient: [[2, 5, 2], [3, 6, 2], [10, 7, 3], [2, 6, 4]],
  power: [[2, 2, 3], [3, 3, 2], [2, 2, 4], [10, 3, 2]],
};

const CONTRAST_FALLBACK =
  "Two different amounts are added: one is \\({base}^{{m}}\\) and the other is \\({base}^{{n}}\\). Together they make \\({base}^{{m}} + {base}^{{n}}\\).";

// Math for a sentence: \( ... \)
const tex = (latex) => `\\(${latex}\\)`;

// "x^m + x^n = x^(m+n)" is the sum trap: false for every x except special cases
const sumTrap = (m, n) => `x^{${m}} + x^{${n}} = x^{${m + n}}`;

// A random whole number from lo to hi
const between = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

/*
  check() for the typed rule (the exponent of a^m · a^n = a^[ ]): the student writes it
  with m and n. Returns null if it is not an expression in m and n (not counted).
    product  m+n  n+m
    quotient m-n
    power    m*n  n*m  mn  m·n  m×n
*/
export function ruleCheck(rule) {
  const name = ruleName(rule);
  return (raw) => {
    const text = String(raw ?? "")
      .toLowerCase()
      .replace(/[−–—]/g, "-")
      .replace(/[×·⋅x]/g, "*")
      .replace(/[\s()]/g, "");
    if (text === "" || !/^[mn+\-*]+$/.test(text)) return null;
    if (name === "product") return text === "m+n" || text === "n+m";
    if (name === "quotient") return text === "m-n";
    const times = text.replace(/\*/g, "");
    return times === "mn" || times === "nm";
  };
}

export default {
  id: "exponent-rules-guided",

  buildSteps(concept, params, context = {}, rng = Math.random) {
    const { base: B, m, n } = params;
    const rule = ruleName(params.rule);
    const answer = resultExponent(rule, m, n);
    const scenario = context.scenario ?? null;
    const values = context.values ?? params;
    const contrast = fill(scenario?.contrast ?? CONTRAST_FALLBACK, values);

    const here = expressionLatex(rule, B, m, n);
    const power = (e) => `${B}^{${e}}`;
    const ruleWord = { product: "add", quotient: "subtract", power: "multiply" }[rule];

    // ---- 1. Explore ----
    const exploreOptions = {
      product: [
        { key: "right", text: tex(power(`${m}+${n}`)) },
        { key: "multiply", text: tex(power(`${m} \\cdot ${n}`)) },
        { key: "sum", text: tex(`${power(m)} + ${power(n)}`) },
      ],
      quotient: [
        { key: "right", text: tex(power(`${m}-${n}`)) },
        { key: "add", text: tex(power(`${m}+${n}`)) },
        { key: "multiply", text: tex(power(`${m} \\cdot ${n}`)) },
      ],
      power: [
        { key: "right", text: tex(power(`${m} \\cdot ${n}`)) },
        { key: "add", text: tex(power(`${m}+${n}`)) },
        { key: "partial", text: tex(`${n} \\cdot ${power(m)}`) },
      ],
    }[rule];
    const exploreHints = {
      product: [
        `Think about how many times the amount is multiplied by ${B} in the whole story.`,
        `The amount is multiplied by ${B} for ${m} days, then for ${n} more days. How many multiplications by ${B} is that altogether?`,
      ],
      quotient: [
        `Think about how many times the amount is divided by ${B}, and how many factors of ${B} it started with.`,
        `It starts as ${tex(power(m))}, which is ${m} factors of ${B}. Each round takes one factor of ${B} away, for ${n} rounds. How many are left?`,
      ],
      power: [
        `Think about how many times the amount is multiplied by ${B} in the whole story.`,
        `One burst multiplies by ${B} ${m} times, and the burst happens ${n} times in a row. How many multiplications by ${B} is that altogether?`,
      ],
    }[rule];

    const explore = {
      id: "explore",
      instructions: "Read the story. Before doing any math, make a prediction.",
      show: ["story"],
      items: [
        choiceItem({
          id: "explore-predict",
          prompt:
            rule === "quotient"
              ? "Predict how much is left at the end of the story. Which expression do you think shows it?"
              : "Predict the total change in the story. Which expression do you think shows it?",
          options: exploreOptions,
          correctKey: "right",
          hints: exploreHints,
          rng,
        }),
        choiceItem({
          id: "explore-contrast",
          prompt: `Here is a different story. ${contrast} Do you think the total can be written as ${tex(power(`${m}+${n}`))}?`,
          options: [
            { key: "yes", text: "Yes, add the exponents" },
            { key: "no", text: "No, it is something different" },
          ],
          correctKey: "no",
          hints: [
            "In this story, is one amount being multiplied again and again, or are two different amounts just being added?",
            `Try small numbers: ${tex("2^{2} + 2^{3} = 4 + 8 = 12")}, but ${tex("2^{2+3} = 2^{5} = 32")}.`,
          ],
          rng,
        }),
      ],
    };

    // ---- 2. Notice: count the factors in small examples ----
    const rows = SAMPLES[rule].map(([b, p, q]) => ({
      expression: expressionLatex(rule, b, p, q),
      writtenOut: writtenOutLatex(rule, b, p, q),
      base: b,
      m: p,
      n: q,
      answer: resultExponent(rule, p, q),
    }));

    // A row or two of each column is filled in by code already, as a worked example.
    // The "factors" and "exponent" columns are picked independently, so the rows don't
    // have to match (e.g. row 1's count is given, but row 3's exponent is).
    const pickRows = (howMany) => new Set(shuffle(range(0, rows.length - 1), rng).slice(0, howMany));
    const prefillCount = pickRows(1 + Math.floor(rng() * 2)); // 1 or 2 rows
    const prefillExponent = pickRows(1 + Math.floor(rng() * 2));
    rows.forEach((row, i) => {
      row.given = {};
      if (prefillCount.has(i)) row.given.count = row.answer;
      if (prefillExponent.has(i)) row.given.exponent = row.answer;
    });
    const countHints = (row) => ({
      product: [
        `Count every ${row.base} in the written-out form. Don't skip any group.`,
        `${tex(`${row.base}^{${row.m}}`)} is ${row.m} factors and ${tex(`${row.base}^{${row.n}}`)} is ${row.n} factors. Put both groups together and count.`,
      ],
      quotient: [
        `Cross out one ${row.base} on the bottom for each ${row.base} on the top. How many are left on top?`,
        `The top has ${row.m} factors and the bottom has ${row.n}. Cancelling takes ${row.n} of the top ones away.`,
      ],
      power: [
        `Count every ${row.base} in the written-out form, group by group.`,
        `Each group has ${row.m} factors, and there are ${row.n} groups. How many factors is that in all?`,
      ],
    }[rule]);
    const exponentHints = (row) => [
      "The exponent counts how many times the base is multiplied. How many factors does the answer have?",
      `The answer is ${row.base} multiplied by itself as many times as you counted, so that count is the exponent.`,
    ];
    const noticeItems = rows.flatMap((row, i) => {
      const items = [];
      if (row.given.count === undefined) {
        items.push(
          numberItem({
            id: `notice-ex-${i}-count`,
            prompt: `Row ${i + 1}: how many factors?`,
            answer: row.answer,
            group: "notice-table",
            row: i,
            col: "count",
            hints: countHints(row),
          })
        );
      }
      if (row.given.exponent === undefined) {
        items.push(
          numberItem({
            id: `notice-ex-${i}-exp`,
            prompt: `Row ${i + 1}: the exponent of the answer`,
            answer: row.answer,
            group: "notice-table",
            row: i,
            col: "exponent",
            hints: exponentHints(row),
          })
        );
      }
      return items;
    });
    const first = rows[0];

    // ---- 3. Represent: type the general rule, then pick the true statement ----
    // (merged into the bottom of Notice, below: same small-chunk reveal, so the rule
    // question appears only once the table is done)
    const lhs = { product: "a^{m} \\cdot a^{n}", quotient: "a^{m} \\div a^{n}", power: "(a^{m})^{n}" }[rule];
    const ruleAnswer = { product: "m+n", quotient: "m-n", power: "m \\cdot n" }[rule];
    const ruleHints = {
      product: "The exponents were added, so write them with a plus sign between.",
      quotient: "The exponents were subtracted. Write the top exponent first: m, then a minus sign, then n.",
      power: "The exponents were multiplied. Write m and n next to each other, or with a dot between.",
    }[rule];
    const equation = {
      product: `${power(m)} \\cdot ${power(n)} = ${power(answer)}`,
      quotient: `${power(m)} \\div ${power(n)} = ${power(answer)}`,
      power: `(${power(m)})^{${n}} = ${power(answer)}`,
    }[rule];
    const statement = (rhs) => ({
      product: `${power(m)} \\cdot ${power(n)} = ${rhs}`,
      quotient: `${power(m)} \\div ${power(n)} = ${rhs}`,
      power: `(${power(m)})^{${n}} = ${rhs}`,
    }[rule]);
    const matchOptions = {
      product: [
        { key: "right", text: tex(statement(power(m + n))) },
        { key: "multiply", text: tex(statement(power(m * n))) },
        { key: "bases", text: tex(statement(`${B * B}^{${m + n}}`)) },
        { key: "sum", text: tex(sumTrap(m, n)) },
      ],
      quotient: [
        { key: "right", text: tex(statement(power(m - n))) },
        { key: "reversed", text: tex(statement(power(`${n}-${m}`))) },
        { key: "add", text: tex(statement(power(m + n))) },
        { key: "sum", text: tex(sumTrap(m, n)) },
      ],
      power: [
        { key: "right", text: tex(statement(power(m * n))) },
        { key: "add", text: tex(statement(power(m + n))) },
        { key: "partial", text: tex(statement(`${power(m)} \\cdot ${n}`)) },
        { key: "sum", text: tex(sumTrap(m, n)) },
      ],
    }[rule];

    const notice = {
      id: "notice",
      instructions:
        "Look at small examples of the same rule, find the pattern, then turn it into a rule that works for any base.",
      show: ["story"],
      tables: {
        "notice-table": {
          kind: "examples",
          prompt:
            rule === "quotient"
              ? "Cancel the matching factors, then count the factors that are left and write the answer as one power."
              : "Count the factors in the written-out form and write the answer as one power.",
          columns: {
            expression: "Expression",
            writtenOut: "Written out",
            count: rule === "quotient" ? "Factors left" : "Factors in all",
            exponent: "Answer: exponent",
          },
          rows,
        },
      },
      items: [
        ...noticeItems,
        choiceItem({
          id: "notice-rule",
          prompt: "What do you do to the two exponents to get the exponent of the answer?",
          options: [
            { key: "add", text: "Add them" },
            { key: "subtract", text: "Subtract them" },
            { key: "multiply", text: "Multiply them" },
            { key: "divide", text: "Divide them" },
          ],
          correctKey: ruleWord, // "add" | "subtract" | "multiply" (also the option keys)
          hints: [
            "Look at your table. Compare the two exponents in each expression with the exponent you wrote.",
            `In the first row, the exponents ${first.m} and ${first.n} turned into ${first.answer}. Which operation does that?`,
          ],
          rng,
        }),
        // Represent, merged in: the rule question appears once the table above is done
        {
          id: "represent-rule",
          move: "pattern-to-rule",
          type: "number",
          keyboard: "text", // letters, not a number
          invalidText: "Write it using m and n, like m + n.",
          prompt: `Write the rule for any base ${tex("a")}. Fill in the exponent of the answer using ${tex("m")} and ${tex("n")}: ${tex(`${lhs} = a^{?}`)}`,
          check: ruleCheck(rule),
          autoAnswer: { product: "m+n", quotient: "m-n", power: "m*n" }[rule], // dev mode only
          answerText: tex(`a^{${ruleAnswer}}`),
          hints: [
            "Look at your table and at your answer to the question about the exponents. Use the letters m and n for the two exponents.",
            ruleHints,
          ],
        },
        choiceItem({
          id: "represent-match",
          prompt: "Which statement is true?",
          options: matchOptions,
          correctKey: "right",
          hints: [
            "Write the expression out as factors, like you did in the table, and count them.",
            `${tex(power(m))} has ${m} factors of ${B}. Check how the other part changes the count, then find the option with that exact exponent. Only one statement is true for every base.`,
          ],
          rng,
        }),
      ],
    };

    // ---- 4. Solve: a big case, then a reverse case ----
    const solve = { id: "solve", ...solveStep() };
    function solveStep() {
      let big, reverse;
      if (rule === "product") {
        const M = between(rng, 12, 18);
        const N = between(rng, 14, 22);
        const missing = between(rng, 5, 14);
        const k = between(rng, 3, 8);
        big = { latex: `${power(M)} \\cdot ${power(N)} = ${power("?")}`, answer: M + N, why: `The exponents are ${M} and ${N}. Combine them the way your rule says.` };
        reverse = { latex: `${power("?")} \\cdot ${power(k)} = ${power(missing + k)}`, answer: missing, why: `Your rule says ? + ${k} = ${missing + k}. Which number plus ${k} makes ${missing + k}?` };
      } else if (rule === "quotient") {
        const N = between(rng, 8, 15);
        const M = N + between(rng, 6, 15);
        const k = between(rng, 3, 8);
        const T = between(rng, 4, 12);
        big = { latex: `${power(M)} \\div ${power(N)} = ${power("?")}`, answer: M - N, why: `The exponents are ${M} and ${N}. Combine them the way your rule says: top first, then bottom.` };
        reverse = { latex: `${power("?")} \\div ${power(k)} = ${power(T)}`, answer: T + k, why: `Your rule says ? − ${k} = ${T}. Which number minus ${k} makes ${T}?` };
      } else {
        const M = between(rng, 5, 9);
        const N = between(rng, 4, 8);
        const a = between(rng, 3, 9);
        const k = between(rng, 2, 6);
        big = { latex: `(${power(M)})^{${N}} = ${power("?")}`, answer: M * N, why: `The exponents are ${M} and ${N}. Combine them the way your rule says.` };
        reverse = { latex: `(${power("?")})^{${k}} = ${power(a * k)}`, answer: a, why: `Your rule says ? · ${k} = ${a * k}. Which number times ${k} makes ${a * k}?` };
      }
      const hintsFor = (why) => [
        `Use the rule you wrote in Represent. It works for any exponents, even big ones. What does it do to the exponents (${ruleWord})?`,
        why,
      ];
      return {
        instructions: "Use your rule on bigger numbers. Then work backwards.",
        show: ["story", "formula", "forms"],
        requires: { formula: "notice", forms: "notice" },
        items: [
          numberItem({
            id: "solve-big",
            prompt: `The same rule, much bigger numbers: ${tex(big.latex)}. What is the missing exponent?`,
            answer: big.answer,
            hints: hintsFor(big.why),
          }),
          numberItem({
            id: "solve-reverse",
            prompt: `Now work backwards: ${tex(reverse.latex)}. What is the missing exponent?`,
            answer: reverse.answer,
            hints: hintsFor(reverse.why),
          }),
        ],
      };
    }

    // ---- 5. Explain ----
    // Fill-in-the-blank, tied to the actual m and n: counting factors is why the rule
    // works, so the student fills in the same arithmetic the rule does (+, -, or ×).
    const explainFill = {
      product: {
        prompt: `Explain why you add the exponents in \\(${here}\\): it is multiplied by ${B}, ${m} times then ${n} more times. Fill in the blank:`,
        parts: ["", "+", "="],
        after: " times in all",
      },
      quotient: {
        prompt: `Explain why you subtract the exponents in \\(${here}\\): it starts with ${m} factors of ${B}, and ${n} of them are divided out. Fill in the blank:`,
        parts: ["", "-", "="],
        after: " factors remain",
      },
      power: {
        prompt: `Explain why you multiply the exponents in \\(${here}\\): that's ${n} groups of ${m} factors of ${B}. Fill in the blank:`,
        parts: ["", "\\times", "="],
        after: " factors in all",
      },
    }[rule];
    const explain = {
      id: "explain",
      instructions: "Explain why the rule works, and when it does not.",
      show: ["story", "formula", "forms"],
      requires: { formula: "notice", forms: "notice" },
      items: [
        pairItem({
          id: "explain-why",
          prompt: explainFill.prompt,
          parts: explainFill.parts,
          after: explainFill.after,
          partLabels: ["first exponent", "second exponent", "total"],
          answers: [m, n, answer],
          hints: [
            `Write \\(${here}\\) out as factors. What does each exponent count?`,
            rule === "product"
              ? "Multiplying the two powers means all the factors are multiplied together. Count them in all."
              : rule === "quotient"
                ? "Each factor on the bottom cancels one factor on the top. Count what is left."
                : "The inner power is repeated, as many times as the outer exponent says. Count all the factors.",
          ],
        }),
        choiceItem({
          id: "explain-contrast",
          prompt: `${contrast} Why can't you write the total as ${tex(power(`${m}+${n}`))}?`,
          options: [
            { key: "right", text: "These are two separate amounts being added. Exponents add only when you multiply one amount again and again." },
            { key: "can", text: "You can: adding the exponents always works." },
            { key: "bases", text: "Because the bases are different." },
            { key: "order", text: "Only because the first exponent is bigger." },
          ],
          correctKey: "right",
          hints: [
            "Look at the story. Is one amount multiplied again and again, or are two different amounts added together?",
            `Try small numbers: ${tex("2^{2} + 2^{3} = 4 + 8 = 12")}, but ${tex("2^{2+3} = 2^{5} = 32")}.`,
          ],
          rng,
        }),
      ],
    };

    // ---- 6. Transfer: variables, no story ----
    const t = (id, latex, ans, hints) =>
      numberItem({ id, prompt: `${tex(latex)}  What is the missing exponent?`, answer: ans, hints });
    const transfer = {
      id: "transfer",
      instructions: "No story this time. The letter x stands for any number, except 0.",
      show: [],
      items: [
        t("transfer-product", "x^{3} \\cdot x^{5} = x^{?}", 8, [
          "Which rule is this: two powers multiplied, divided, or a power of a power?",
          "Two powers of the same base are multiplied. Combine the exponents 3 and 5 the way the rule says.",
        ]),
        t("transfer-quotient", "x^{9} \\div x^{4} = x^{?}", 5, [
          "Which rule is this: two powers multiplied, divided, or a power of a power?",
          "Two powers of the same base are divided. Take the bottom exponent away from the top one.",
        ]),
        t("transfer-power", "(x^{2})^{3} = x^{?}", 6, [
          "Which rule is this: two powers multiplied, divided, or a power of a power?",
          "A power is raised to another power: 3 groups, each with 2 factors of x. How many factors is that?",
        ]),
        t("transfer-zero", "x^{4} \\div x^{4} = x^{?}", 0, [
          "Anything divided by itself is 1. So what is x^4 ÷ x^4 as a number?",
          "Use the rule too: top exponent minus bottom exponent. Which power of x equals 1?",
        ]),
        t("transfer-negative", "x^{2} \\div x^{5} = x^{?}", -3, [
          "Use the same rule: top exponent minus bottom exponent, even though the bottom one is bigger.",
          "2 − 5 gives a negative number. Written out, x² ÷ x⁵ leaves 3 factors of x on the bottom, which is why the exponent is negative.",
        ]),
        choiceItem({
          id: "transfer-sum",
          prompt: `Simplify ${tex("x^{3} + x^{5}")} if possible.`,
          options: [
            { key: "right", text: "It cannot be combined" },
            { key: "add", text: tex("x^{8}") },
            { key: "double", text: tex("2x^{8}") },
            { key: "multiply", text: tex("x^{15}") },
          ],
          correctKey: "right",
          hints: [
            "Are the powers being multiplied, or are two different amounts being added?",
            `Try x = 2: ${tex("2^{3} + 2^{5} = 8 + 32 = 40")}. Does any option give 40?`,
          ],
          rng,
        }),
        choiceItem({
          id: "transfer-same",
          prompt: `Simplify ${tex("x^{3} + x^{3}")}.`,
          options: [
            { key: "right", text: tex("2x^{3}") },
            { key: "add", text: tex("x^{6}") },
            { key: "double", text: tex("2x^{6}") },
            { key: "multiply", text: tex("x^{9}") },
          ],
          correctKey: "right",
          hints: [
            "These are two copies of the same amount. Think of it like one apple plus one apple.",
            `Try x = 2: ${tex("2^{3} + 2^{3} = 8 + 8 = 16")}. Which option is 16?`,
          ],
          rng,
        }),
      ],
    };

    // helperCards (js/views/formulaHelper.js): Explore and Notice (which now includes
    // Represent) may only show "exponent-notation" (what a^n means), never "rule" —
    // the very thing Notice/Represent is discovering. Solve, Explain and Transfer may
    // show both, the same point the formula view itself is allowed to show the rule.
    return [explore, notice, solve, explain, transfer].map((step) => ({
      ...step,
      helperCards: ["explore", "notice"].includes(step.id) ? ["exponent-notation"] : ["exponent-notation", "rule"],
    }));
  },
};
