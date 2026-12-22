// Singular/plural wording in the real story templates (js/data/sampleScenarios.js),
// filled through views/scenario.js's fillPlaceholders. Run with `npm test`.
import assert from "node:assert/strict";
import { load } from "../helpers.mjs";

const { sampleScenarios } = await load("js/data/sampleScenarios.js");
const { fillPlaceholders } = await load("js/views/scenario.js");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// Every {key:singular|plural} used anywhere in a template, so every one of them gets
// exercised at both n = 1 (singular) and n = 5 (plural), whatever the key is called.
const pluralKeyPattern = /\{(\w+):([^{}|]*)\|([^{}]*)\}/g;

function collectPluralKeys(text) {
  const keys = new Set();
  for (const m of text.matchAll(pluralKeyPattern)) keys.add(m[1]);
  return keys;
}

// Base values so every OTHER placeholder in the template (not under test) still fills
const BASE = { b: 20, absM: 4, qx: 8, target: 4, yStart: 20, k: 4, h: 3, xEnd: 6, a: 64, base: 2, m: 3, n: 2 };

let scenariosChecked = 0;
for (const [conceptId, byInterest] of Object.entries(sampleScenarios)) {
  for (const [interest, byVariant] of Object.entries(byInterest)) {
    for (const [variant, scenario] of Object.entries(byVariant)) {
      for (const field of ["story", "guidedStory", "question", "reverseQuestion", "returnQuestion", "contrast"]) {
        const text = scenario[field];
        if (!text) continue;
        const keys = collectPluralKeys(text);
        if (keys.size === 0) continue;
        scenariosChecked++;
        for (const key of keys) {
          const singular = fillPlaceholders(text, { ...BASE, [key]: 1 });
          const plural = fillPlaceholders(text, { ...BASE, [key]: 5 });
          ok(!singular.includes("{") && !plural.includes("{"), `${conceptId}/${interest}/${variant} ${field}: no leftover placeholder (key ${key})`);
          ok(singular !== plural, `${conceptId}/${interest}/${variant} ${field}: singular and plural actually differ (key ${key}): "${singular}" vs "${plural}"`);
        }
      }
    }
  }
}
ok(scenariosChecked > 0, "at least one template uses {key:singular|plural}");
console.log(`checked ${scenariosChecked} template fields with a singular/plural placeholder`);

// The exact wording from the task: "1 ball gets lost", "1 coin", "1 song" (numbers are
// wrapped in \(...\) for KaTeX, so "1" renders as "\(1\)" right before the word)
{
  const balls = sampleScenarios["linear-equation"].sports.decrease.story;
  const filledBalls = fillPlaceholders(balls, { ...BASE, b: 1, absM: 1 });
  ok(filledBalls.includes("\\(1\\) ball gets lost"), `"1 ball gets lost" (not "1 balls get lost"): ${filledBalls}`);
  const coins = sampleScenarios["linear-equation"].gaming.increase.story;
  ok(fillPlaceholders(coins, { ...BASE, b: 1, absM: 1 }).includes("\\(1\\) coin"), "1 coin, not 1 coins");
  const songs = sampleScenarios["linear-equation"].music.increase.story;
  ok(fillPlaceholders(songs, { ...BASE, b: 1, absM: 1 }).includes("\\(1\\) song"), "1 song, not 1 songs");
}

// Plural stays correct for a non-1 count too (the common case)
{
  const balls = sampleScenarios["linear-equation"].sports.decrease.story;
  const filled = fillPlaceholders(balls, { ...BASE, b: 20, absM: 4 });
  ok(filled.includes("practice balls") && filled.includes("balls get lost"), `plural wording kept: ${filled}`);
}

// Exponent Rules: m, n and base are always >= 2 by this concept's own constraints, so
// no template there needs {singular|plural} at all
{
  const hasPlural = Object.values(sampleScenarios["exponent-rules"]).some((byInterest) =>
    Object.values(byInterest).some((byRule) =>
      Object.values(byRule).some((s) => collectPluralKeys(s.story ?? "").size > 0 || collectPluralKeys(s.contrast ?? "").size > 0)
    )
  );
  ok(!hasPlural, "Exponent Rules templates have no singular/plural placeholders (m, n, base are never 1)");
}

console.log(`\nAll ${checks} plural-scenario checks passed.`);
