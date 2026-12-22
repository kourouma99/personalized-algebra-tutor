// textFill logic (js/core/textFill.js, shared by views/scenario.js's fillPlaceholders
// and flows/flowHelpers.js's fill). Run with `npm test`.
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { isSingular, fillPlaceholders } = await load("js/core/textFill.js");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// isSingular: only a count of exactly 1 (or -1) is singular
for (const n of [1, -1]) ok(isSingular(n) === true, `isSingular(${n})`);
for (const n of [0, 2, -2, 3, 10, 0.5, 1.5]) ok(isSingular(n) === false, `!isSingular(${n})`);

// Plain {key}: unchanged from before
ok(fillPlaceholders("{x} games", { x: 5 }) === "5 games", "plain placeholder");
ok(fillPlaceholders("{x} games", {}) === "{x} games", "unknown key left as-is");

// {key:singular|plural}: picks the word that matches the count
ok(fillPlaceholders("{n} {n:ball|balls}", { n: 1 }) === "1 ball", "singular at 1");
ok(fillPlaceholders("{n} {n:ball|balls}", { n: -1 }) === "-1 ball", "singular at -1");
for (const n of [0, 2, 3, 10]) {
  ok(fillPlaceholders("{n} {n:ball|balls}", { n }) === `${n} balls`, `plural at ${n}`);
}

// A full sentence, both forms used together (the kind of thing a story template does)
ok(
  fillPlaceholders("You have {n} {n:ball|balls} left.", { n: 1 }) === "You have 1 ball left.",
  "sentence: singular"
);
ok(
  fillPlaceholders("You have {n} {n:ball|balls} left.", { n: 7 }) === "You have 7 balls left.",
  "sentence: plural"
);

// Works for any pair of words, e.g. verb agreement, not just nouns
ok(fillPlaceholders("{n} {n:gets|get} lost.", { n: 1 }) === "1 gets lost.", "verb form: singular");
ok(fillPlaceholders("{n} {n:gets|get} lost.", { n: 3 }) === "3 get lost.", "verb form: plural");

// An irregular plural (not just "+s") works too, since both forms are spelled out
ok(fillPlaceholders("{n} {n:foot|feet}", { n: 1 }) === "1 foot", "irregular plural: singular");
ok(fillPlaceholders("{n} {n:foot|feet}", { n: 2 }) === "2 feet", "irregular plural: plural");

// Unknown key in the {key:singular|plural} form: left as-is too
ok(fillPlaceholders("{missing:ball|balls}", {}) === "{missing:ball|balls}", "unknown plural key left as-is");

// Math placeholders like \(x\) (no braces) are untouched; only {curly} ones are filled
ok(fillPlaceholders("\\(x\\) {n:ball|balls}", { n: 1 }) === "\\(x\\) ball", "bare \\(x\\) left alone");

console.log(`\nAll ${checks} textFill checks passed.`);
