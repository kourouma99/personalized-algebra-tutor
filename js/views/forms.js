/*
  forms.js — shows the same example in more than one form (written out, exponent form).

  GENERIC view: it never builds the math itself. It asks the concept with
  concept.forms(params), which returns [{ title, latex }], and hands each line to
  views/mathRender.js. A concept without forms() gets an empty card.

  Draws into #forms in index.html.
*/

import { renderMath } from "./mathRender.js";

export function renderForms(state) {
  const container = document.getElementById("forms");
  if (!container) return;
  container.textContent = "";

  if (!state.concept?.forms || !state.params) return;

  const heading = document.createElement("h2");
  heading.textContent = "Your example";
  container.appendChild(heading);

  for (const { title, latex } of state.concept.forms(state.params)) {
    const name = document.createElement("p");
    name.className = "forms-title";
    name.textContent = title;

    const line = document.createElement("div");
    line.className = "forms-line";
    renderMath(line, latex);

    container.append(name, line);
  }
}
