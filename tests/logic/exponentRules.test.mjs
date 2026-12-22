// Exponent Rules logic. Run with `npm test` (or node tests/logic/exponentRules.test.mjs).
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT as dir, RUNS } from "../helpers.mjs";
const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
const { default: rules } = await load("js/concepts/algebra/exponentRules.js");
const { RULES, resultExponent } = await load("js/concepts/algebra/exponentMath.js");
const { default: flow, ruleCheck } = await load("js/flows/exponentRulesFlow.js");
const engine = await load("js/core/flowEngine.js");
const { validateParams } = await load("js/core/validator.js");
const { getScenario } = await load("js/data/sampleScenarios.js");
const { fillPlaceholders } = await load("js/views/scenario.js");
const { steps: sequenceSteps } = await load("js/core/sequence.js");
const { getConcept, listConcepts } = await load("js/core/conceptRegistry.js");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const interests = ["sports", "music", "gaming", "animals"];
const seenRules = {};
const seenBases = {};
const allHints = [];

ok(getConcept("exponent-rules") === rules && listConcepts().at(-1) === rules, "registered last");
ok(rules.name === "Exponent Rules" && rules.flow && !rules.representations.includes("graph"), "named, guided, no graph");

// Every story: one per interest per rule, with a contrast story, and no placeholder left over
for (const interest of interests) {
  for (const rule of RULES) {
    const s = getScenario(rules.id, interest, rule);
    ok(s && s.title && s.story && s.contrast, `scenario ${interest}/${rule}`);
    const values = { base: 3, m: 5, n: 2 };
    for (const text of [s.story, s.contrast]) {
      const filled = fillPlaceholders(text, values);
      ok(!/\{[a-z]+\}/.test(filled) && !filled.includes("undefined"), `placeholders filled: ${filled}`);
      ok(filled.includes("3^{5}") || filled.includes("3\\)"), `uses the numbers: ${filled}`);
    }
    ok(/\{m\}|\{base\}/.test(s.contrast) && s.contrast.includes("{base}^{{m}}") && s.contrast.includes("{base}^{{n}}"), "contrast uses both powers");
    ok(!/\d/.test(s.contrast.replace(/\{[a-z]+\}/g, "")), `no extra numbers in the contrast: ${s.contrast}`);
  }
}

// The validator accepts generated params and rejects bad ones
const good = { base: 2, m: 5, n: 3, rule: 0 };
ok(validateParams(rules, good).valid, "good params");
for (const bad of [
  { ...good, base: 5 }, { ...good, rule: 3 }, { ...good, m: 3 }, { ...good, m: 1 }, { ...good, n: 2.5 },
  { base: 2, m: 3, n: 5, rule: 1 }, { base: 2, m: 3, n: 3, rule: 1 }, { base: 2, m: 7, n: 6, rule: 0 },
  { base: 2, m: 5, n: 3, rule: 2 }, { ...good, rule: "product" },
]) ok(!validateParams(rules, bad).valid, `rejects ${JSON.stringify(bad)}`);

// The typed rule: any sensible way of writing it
{
  const yes = { product: ["m+n", "n + m", "(m+n)", "m+ n"], quotient: ["m-n", "m − n", "m–n", "(m - n)"], power: ["m*n", "mn", "nm", "m·n", "m × n", "m x n", "n*m"] };
  const no = {
    product: ["m*n", "m-n", "m", "mn", "n-m", "m+n+n"],
    quotient: ["n-m", "m+n", "m*n", "m/n", "n"],
    power: ["m+n", "m-n", "m", "mn+n"],
  };
  for (const rule of RULES) {
    const check = ruleCheck(rule);
    for (const t of yes[rule]) ok(check(t) === true, `${rule}: "${t}" accepted`);
    for (const t of no[rule]) ok(check(t) === false || check(t) === null, `${rule}: "${t}" rejected`);
    for (const t of no[rule].filter((x) => /^[mn+\-*]+$/.test(x))) ok(check(t) === false, `${rule}: "${t}" is wrong, not unreadable`);
    for (const t of ["", "  ", "5", "3+4", "hello"]) ok(check(t) === null, `${rule}: "${t}" is not counted`);
  }
}

// Real arithmetic with BigInt, so a wrong answer cannot hide in the same formula
const power = (b, e) => BigInt(b) ** BigInt(e);

for (let n = 0; n < RUNS; n++) {
  const params = rules.generateParams();
  const { base: B, m, n: nn, rule: ruleIndex } = params;
  const rule = RULES[ruleIndex];
  const answer = resultExponent(rule, m, nn);
  seenRules[rule] = (seenRules[rule] ?? 0) + 1;
  seenBases[B] = (seenBases[B] ?? 0) + 1;

  ok(validateParams(rules, params).valid, `generated params are valid: ${JSON.stringify(params)}`);
  ok(m !== nn && m >= 2 && nn >= 2, "different exponents, at least 2");
  if (rule === "quotient") ok(m > nn, "quotient: m > n");
  ok(rules.storyValues(params).variant === rule, "variant is the rule name");
  ok(answer >= 1 && Number.isInteger(answer), "positive whole answer");
  // the math itself
  const left = { product: power(B, m) * power(B, nn), quotient: power(B, m) / power(B, nn), power: power(power(B, m), nn) }[rule];
  ok(left === power(B, answer), `${rule}: ${B}^${m}, ${B}^${nn} -> ${B}^${answer}`);
  ok(rules.forms(params).length === 2 && rules.forms(params).every((f) => f.latex.includes("=")), "two forms");
  ok(rules.forms(params)[0].latex.includes("\\cdot"), "written out");
  ok(rules.formulaLatex(params).includes("a^{m}") && rules.formulaText(params).includes("a^m"), "general rule");

  // with a story (varied by interest), and without one (custom interest)
  const values = rules.storyValues(params);
  const scenario = n % 5 === 0 ? null : getScenario(rules.id, interests[n % 4], values.variant);
  const run = engine.createRun(flow, rules, params, { scenario, values });
  const steps = run.steps;
  const items = Object.fromEntries(steps.flatMap((s) => s.items).map((i) => [i.id, i]));
  // 5 of sequence.js's 6 steps: Represent is merged into the bottom of Notice
  ok(steps.map((s) => s.id).join() === "explore,notice,solve,explain,transfer", "step ids (Represent merged into Notice)");
  ok(steps.every((s) => sequenceSteps.some((seq) => seq.id === s.id)), "every step id is still one of sequence.js's six");

  // 1. Explore: a prediction, then the sum-trap contrast
  const predict = items["explore-predict"];
  ok(predict.options.length === 3 && predict.options.filter((o) => predict.check(o.key)).length === 1, "one right prediction");
  ok(new Set(predict.options.map((o) => o.text)).size === 3, "distinct prediction options");
  ok(predict.check("right") && !predict.check("multiply") && !predict.check("add") && !predict.check("sum") && !predict.check("partial"), "predict right key");
  const rightText = predict.options.find((o) => o.key === "right").text;
  ok(rightText.includes(`${B}^{${answer === m + nn ? `${m}+${nn}` : rule === "quotient" ? `${m}-${nn}` : `${m} \\cdot ${nn}`}}`), `predict shows the right power: ${rightText}`);
  const contrast = items["explore-contrast"];
  ok(contrast.check("no") && !contrast.check("yes"), "two separate amounts: not B^(m+n)");
  ok(contrast.prompt.includes(`${B}^{${m}} + ${B}^{${nn}}`) && !/\{[a-z]+\}/.test(contrast.prompt), `contrast prompt: ${contrast.prompt}`);

  // 2. Notice: 4 rows, count and exponent boxes (1-2 of each prefilled by code), then
  // what happens to the exponents
  const table = steps[1].tables["notice-table"];
  ok(table.kind === "examples" && table.rows.length === 4, "4 examples");
  const cells = steps[1].items.filter((i) => i.group === "notice-table");
  const givenCount = table.rows.filter((r) => r.given.count !== undefined).length;
  const givenExponent = table.rows.filter((r) => r.given.exponent !== undefined).length;
  ok(givenCount === 1 || givenCount === 2, `1 or 2 rows prefill "factors": ${givenCount}`);
  ok(givenExponent === 1 || givenExponent === 2, `1 or 2 rows prefill "exponent": ${givenExponent}`);
  ok(cells.length === 8 - givenCount - givenExponent, "prefilled cells are not items to answer");
  table.rows.forEach((row, i) => {
    ok(row.m !== row.n && row.m >= 2 && row.n >= 2 && row.m + row.n !== row.m * row.n, "examples tell the rules apart");
    ok(row.answer === resultExponent(rule, row.m, row.n), "row answer");
    const exp = { product: row.m + row.n, quotient: row.m - row.n, power: row.m * row.n }[rule];
    ok(row.answer === exp, "row answer from the formula");
    // a prefilled cell shows the right answer already; others are still boxes to check
    if (row.given.count !== undefined) ok(row.given.count === exp, `row ${i} count prefilled correctly`);
    else {
      const cell = items[`notice-ex-${i}-count`];
      ok(cell.check(String(exp)) === true && cell.check(String(exp + 1)) === false && cell.check("") === null, `row ${i} count`);
    }
    if (row.given.exponent !== undefined) ok(row.given.exponent === exp, `row ${i} exponent prefilled correctly`);
    else {
      const cell = items[`notice-ex-${i}-exp`];
      ok(cell.check(String(exp)) === true && cell.check(String(exp + 1)) === false && cell.check("") === null, `row ${i} exp`);
    }
    const factorsOf = (text) => text.replace(/\\frac|\\cdot|[{}()]/g, " ").split(/\s+/).filter((t) => t === String(row.base)).length;
    const written = row.writtenOut;
    if (rule === "product") ok(factorsOf(written) === row.m + row.n, `written out has ${row.m + row.n} factors: ${written}`);
    if (rule === "power") ok(factorsOf(written) === row.m * row.n, `written out has ${row.m * row.n} factors: ${written}`);
    if (rule === "quotient") ok(factorsOf(written) === row.m + row.n, `top and bottom factors: ${written}`);
  });
  const how = items["notice-rule"];
  const rightKey = { product: "add", quotient: "subtract", power: "multiply" }[rule];
  for (const k of ["add", "subtract", "multiply", "divide"]) ok(how.check(k) === (k === rightKey), `notice-rule ${k}`);

  // 3. Represent, merged into the bottom of Notice: type the rule, then pick the true statement
  const typed = items["represent-rule"];
  ok(typed.keyboard === "text" && typed.invalidText.includes("m and n"), "typed rule uses the text keyboard");
  ok(typed.check({ product: "m+n", quotient: "m-n", power: "m*n" }[rule]) === true, "typed rule right");
  ok(typed.check({ product: "m*n", quotient: "n-m", power: "m+n" }[rule]) === false, "typed rule wrong");
  const match = items["represent-match"];
  ok(match.options.length === 4 && new Set(match.options.map((o) => o.text)).size === 4, "4 distinct statements");
  ok(match.options.filter((o) => match.check(o.key)).length === 1 && match.check("right"), "one true statement");
  ok(match.options.some((o) => o.key === "sum" && o.text.includes(`x^{${m}} + x^{${nn}} = x^{${m + nn}}`)), "sum trap option in Represent");
  const wanted = { product: ["right", "multiply", "bases", "sum"], quotient: ["right", "reversed", "add", "sum"], power: ["right", "add", "partial", "sum"] }[rule];
  ok(match.options.map((o) => o.key).sort().join() === [...wanted].sort().join(), `Represent misconceptions for ${rule}: ${match.options.map((o) => o.key)}`);
  ok(!steps[1].show.includes("formula") && !steps[1].show.includes("forms"), "the rule is not shown before Notice (incl. Represent) is done");

  // 4. Solve: a big case and a reverse case, checked with real arithmetic
  ok(steps[2].requires.formula === "notice" && steps[2].requires.forms === "notice", "solve holds the formula back");
  for (const id of ["solve-big", "solve-reverse"]) {
    const it = items[id];
    const exps = [...it.prompt.matchAll(/\^\{(\d+|\?)\}/g)].map((x) => x[1]);
    ok(exps.length === 3, `three exponents in: ${it.prompt}`);
    ok(it.check(String(it.answer)) === true && it.check(String(it.answer + 1)) === false, `${id} check`);
    ok(Number.isInteger(it.answer) && it.answer > 0, "whole positive answer");
    const [x, y, z] = exps.map((e) => (e === "?" ? null : Number(e)));
    let left, right;
    if (id === "solve-big") {
      ok(x >= 5 && y >= 4 && (rule === "power" || Math.max(x, y) >= 8), `bigger numbers than Notice: ${exps}`);
      left = { product: power(B, x) * power(B, y), quotient: power(B, x) / power(B, y), power: power(power(B, x), y) }[rule];
      right = power(B, it.answer);
    } else {
      ok(x === null, "the unknown is on the left");
      const a = BigInt(it.answer);
      left = { product: power(B, it.answer) * power(B, y), quotient: power(B, it.answer) / power(B, y), power: power(B, it.answer) ** BigInt(y) }[rule];
      right = power(B, z);
      ok(a > 0n, "positive");
    }
    ok(left === right, `${id} (${rule}, base ${B}): ${it.prompt} = ${it.answer}`);
  }
  ok(items["solve-big"].prompt.includes(`${B}^{`), "solve uses the story's base");

  // 5. Explain: a fill-in-the-blank tied to the actual m, n (checked from code); the
  // sum trap stays a multiple-choice question of its own (explain-contrast)
  const why = items["explain-why"];
  ok(why.type === "pair" && why.partLabels.length === 3, "explain-why: three blanks");
  ok(why.check([String(m), String(nn), String(answer)]) === true, "explain-why right answer");
  ok(why.check([String(m), String(nn), String(answer + 1)]) === false, "explain-why wrong total");
  ok(why.check([String(m), String(nn)]) === null, "explain-why missing blank not counted");
  const contrastWhy = items["explain-contrast"];
  ok(contrastWhy.check("right") && !contrastWhy.check("can") && contrastWhy.options.length === 4, "explain-contrast");
  ok(contrastWhy.prompt.includes(`${B}^{${m}} + ${B}^{${nn}}`) && !/\{[a-z]+\}/.test(contrastWhy.prompt), "contrast story shown again");

  // 6. Transfer: variables, no story, zero and negative exponents, the sum trap
  ok(steps[4].show.length === 0, "no story in Transfer");
  const T = (id, expected) => ok(items[id].check(String(expected)) === true && items[id].check(String(expected + 1)) === false, `${id} = ${expected}`);
  T("transfer-product", 8); T("transfer-quotient", 5); T("transfer-power", 6); T("transfer-zero", 0); T("transfer-negative", -3);
  ok(items["transfer-negative"].check("−3") === true, "typographic minus accepted");
  ok(2n ** 3n * 2n ** 5n === 2n ** 8n && 2n ** 9n / 2n ** 4n === 2n ** 5n && (2n ** 2n) ** 3n === 2n ** 6n && 2n ** 4n / 2n ** 4n === 1n, "transfer arithmetic");
  ok(2 ** 2 / 2 ** 5 === 2 ** -3, "negative exponent arithmetic");
  const sum = items["transfer-sum"];
  ok(sum.check("right") && sum.options.find((o) => o.key === "right").text === "It cannot be combined", "x^3 + x^5 cannot be combined");
  ok(sum.options.filter((o) => sum.check(o.key)).length === 1, "one right answer");
  ok(2 ** 3 + 2 ** 5 === 40 && ![2 ** 8, 2 * 2 ** 8, 2 ** 15].includes(40), "the sum really is different");
  const same = items["transfer-same"];
  ok(same.check("right") && same.options.find((o) => o.key === "right").text.includes("2x^{3}"), "x^3 + x^3 = 2x^3");
  ok(2 ** 3 + 2 ** 3 === 2 * 2 ** 3, "2x^3 arithmetic");
  ok(steps[4].items.map((i) => i.id).join() === "transfer-product,transfer-quotient,transfer-power,transfer-zero,transfer-negative,transfer-sum,transfer-same", "transfer items in order");

  // Dev auto-answers are all correct
  for (const it of Object.values(items)) ok(it.check(engine.autoAnswerFor(it)) === true, `auto-answer ${it.id}`);

  // Hints: 2 per item, readable
  run.steps.forEach((step, si) => {
    for (const it of step.items) {
      ok(it.hints?.length === 2, `2 hints ${it.id}`);
      engine.requestHint(run, si, it.id);
      engine.requestHint(run, si, it.id);
      for (const t of engine.getProgress(run, it.id).hints) {
        allHints.push(t);
        ok(typeof t === "string" && t.length > 10 && !/undefined|NaN|\[object/.test(t), `hint text ${it.id}: ${t}`);
      }
    }
  });
}

ok(Object.keys(seenRules).length === 3 && Object.keys(seenBases).length === 3, `every rule and base came up: ${JSON.stringify(seenRules)} ${JSON.stringify(seenBases)}`);
console.log(`hint texts checked: ${allHints.length}`);
console.log("rules:", seenRules, "bases:", seenBases);

// The engine: the examples table, re-answering, a typed rule, skipping
{
  const params = { base: 2, m: 3, n: 4, rule: 0 };
  const run = engine.createRun(flow, rules, params, {});
  const table = run.steps[1].tables["notice-table"];
  const rowAnswers = { 0: 5, 1: 5, 2: 7, 3: 6 };
  const openItems = run.steps[1].items.filter((it) => it.group === "notice-table");

  // prefilled cells already show the right answer; they are not something to check
  table.rows.forEach((row, i) => {
    if (row.given.count !== undefined) ok(row.given.count === rowAnswers[i], `row ${i} count prefilled`);
    if (row.given.exponent !== undefined) ok(row.given.exponent === rowAnswers[i], `row ${i} exponent prefilled`);
  });
  ok(openItems.length >= 2 && openItems.length <= 6, `2-6 cells left to answer: ${openItems.length}`);

  engine.submitGroup(run, 1, [[openItems[0].id, "999"]]);
  ok(engine.getProgress(run, openItems[0].id).feedback.kind === "wrong", "wrong cell flagged");
  engine.submitGroup(run, 1, [[openItems[1].id, ""]]);
  ok(engine.getProgress(run, openItems[1].id).attempts === 0, "blank box not counted");
  ok(engine.visibleItems(run, 1).length === openItems.length, "the whole table is one unit; the question comes after it");
  const { entries } = engine.submitGroup(run, 1, openItems.map((it) => [it.id, String(rowAnswers[it.row])]));
  ok(entries.every((e) => e.correct === true), "table answers logged");
  ok(engine.visibleItems(run, 1).some((i) => i.id === "notice-rule"), "question appears when the table is done");
  ok(engine.submitAnswer(run, 1, "notice-rule", "multiply").status === "wrong", "multiplying the exponents is wrong for a product");

  const typed = engine.submitAnswer(run, 1, "represent-rule", "m*n");
  ok(typed.status === "wrong" && engine.submitAnswer(run, 1, "represent-rule", "!!").status === "invalid", "typed rule wrong / unreadable");
  ok(engine.submitAnswer(run, 1, "represent-rule", "n + m").status === "correct", "typed rule right");
  ok(engine.submitAnswer(run, 1, "represent-rule", "m+n").status === "correct-again", "typed rule can be answered again");
  ok(engine.skipStep(run, 3).entry.type === "skip", "skip works"); // step 3 = Explain
  const r = engine.revealAnswer(run, 1, "represent-match");
  ok(r.entry === null, "answer only after the hints");
}

// Custom wording is never needed: no scenario still builds a full worksheet
{
  const run = engine.createRun(flow, rules, { base: 10, m: 6, n: 3, rule: 1 }, {});
  ok(run.steps.length === 5 && run.steps.every((s) => s.items.length > 0), "no scenario: five steps (Represent merged into Notice)");
  ok(!/\{[a-z]+\}/.test(run.steps[0].items[1].prompt), "fallback contrast filled in");
}
console.log(`\nAll ${checks} exponent rules checks passed.`);
