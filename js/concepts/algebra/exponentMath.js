/*
  exponentMath.js — the math of the three exponent rules, shared by the concept
  (exponentRules.js) and its worksheet (flows/exponentRulesFlow.js). No DOM, no wording.

    product    a^m · a^n = a^(m+n)
    quotient   a^m ÷ a^n = a^(m−n)
    power      (a^m)^n   = a^(m·n)

  A rule is its name ("product" | "quotient" | "power") or its index in RULES
  (concept params store the index, because every param must be a number).
*/

export const RULES = ["product", "quotient", "power"];

export function ruleName(rule) {
  const name = typeof rule === "number" ? RULES[rule] : rule;
  if (!RULES.includes(name)) throw new Error(`Unknown rule "${rule}"`);
  return name;
}

// The exponent of the answer
export function resultExponent(rule, m, n) {
  const name = ruleName(rule);
  if (name === "product") return m + n;
  if (name === "quotient") return m - n;
  return m * n;
}

// "3 \cdot 3 \cdot 3" for base 3, count 3 (count >= 1)
export function factors(base, count) {
  return Array.from({ length: count }, () => String(base)).join(" \\cdot ");
}

// The expression itself, e.g. 3^{3} \cdot 3^{4}
export function expressionLatex(rule, base, m, n) {
  const name = ruleName(rule);
  if (name === "product") return `${base}^{${m}} \\cdot ${base}^{${n}}`;
  if (name === "quotient") return `${base}^{${m}} \\div ${base}^{${n}}`;
  return `(${base}^{${m}})^{${n}}`;
}

// The same expression with every factor written out
export function writtenOutLatex(rule, base, m, n) {
  const name = ruleName(rule);
  if (name === "product") return `(${factors(base, m)})(${factors(base, n)})`;
  if (name === "quotient") return `\\frac{${factors(base, m)}}{${factors(base, n)}}`;
  return Array.from({ length: n }, () => `(${factors(base, m)})`).join("");
}
