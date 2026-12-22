/*
  scenario.js — shows the personalized story text.

  GENERIC view. The wording comes from data/sampleScenarios.js (fake "AI output"),
  looked up by concept id + interest id. The numbers come from state.params.
  The story text contains placeholders like {m} and {b}, and this view
  replaces them with the real numbers, so the story always matches the math.
  Math inside the story is wrapped in \( ... \) and rendered with KaTeX
  through views/mathRender.js (never by calling KaTeX directly).

  Later, the AI backend will produce the wording instead of sampleScenarios.js,
  but this view will work the same way.

  Draws into #scenario in index.html.
*/

import { getScenario } from "../data/sampleScenarios.js";
import { renderTextWithMath } from "./mathRender.js";

// Replace every {key} with params[key]; leave unknown keys visible so mistakes show
export function fillPlaceholders(text, params) {
  return text.replace(/\{(\w+)\}/g, (match, key) =>
    key in params ? String(params[key]) : match
  );
}

// showQuestion: false hides the story's question (the guided flow asks it later, in Solve)
// guided: true uses the scenario's guidedStory if it has one (a version that doesn't give
//         away what the worksheet asks, e.g. quadratic leaves out "back at the start after 2h")
export function renderScenario(state, { showQuestion = true, guided = false } = {}) {
  const container = document.getElementById("scenario");
  if (!container) return;
  container.textContent = "";

  if (!state.interest || !state.params) {
    container.textContent = "Pick an interest to start!";
    return;
  }

  // Ask the concept for story values (e.g. absM) and which variant fits
  const values = state.concept.storyValues
    ? state.concept.storyValues(state.params)
    : state.params;

  const scenario = getScenario(state.concept.id, state.interest, values.variant);
  if (!scenario) {
    container.textContent = "No scenario found for this interest yet.";
    return;
  }

  const title = document.createElement("h2");
  title.textContent = scenario.title;

  const story = document.createElement("p");
  const storyText = guided && scenario.guidedStory ? scenario.guidedStory : scenario.story;
  renderTextWithMath(story, fillPlaceholders(storyText, values));

  container.append(title, story);

  // What x and y mean in this story (not the formula itself, which stays hidden
  // until Represent). Shown from step 1 on, since the story card is pinned from
  // Explore onward. A concept without x/y (e.g. Exponent Rules) has no labels, so
  // nothing extra is shown.
  if (scenario.labels) {
    const variables = document.createElement("p");
    variables.className = "scenario-variables";
    renderTextWithMath(variables, `\\(x\\) = ${scenario.labels.x}, \\(y\\) = ${scenario.labels.y}`);
    container.appendChild(variables);
  }

  if (scenario.question && showQuestion) {
    const question = document.createElement("p");
    question.className = "scenario-question";
    renderTextWithMath(question, fillPlaceholders(scenario.question, values));
    container.appendChild(question);
  }
}