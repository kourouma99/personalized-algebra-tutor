import { state, setState } from "./state.js";
import { validateParams } from "./core/validator.js";
import { renderSequence, nextStep, previousStep } from "./core/sequence.js";
import {
  createRun,
  submitAnswer,
  submitGroup,
  requestHint,
  revealAnswer,
  skipStep,
  canMoveOn,
  canVisit,
  markVisited,
  stepStatus,
  startEntry,
  autoAnswerFor,
  visibleRepresentations,
  graphHighlightFor,
} from "./core/flowEngine.js";
import { interests } from "./data/interests.js";
import { getScenario } from "./data/sampleScenarios.js";
import { renderInterestPicker } from "./views/interestPicker.js";
import { renderScenario } from "./views/scenario.js";
import { renderFormula } from "./views/formula.js";
import { renderForms } from "./views/forms.js";
import { renderTable } from "./views/table.js";
import { initGraphing, renderGraph, renderNumberLine, clearMiniGraphs } from "./views/graph.js";

import { renderConceptPicker } from "./views/conceptPicker.js";
import { renderFlow } from "./views/flowView.js";
import { rememberFocus, restoreFocus } from "./views/focus.js";
import { getConcept, listConcepts } from "./core/conceptRegistry.js";
import { currentUser, signOut } from "./auth/authClient.js";
import { renderSignIn } from "./views/signIn.js";


const MAX_ATTEMPTS = 100;

// Dev mode for testing (open the page with ?dev=1): every step is clickable in the step bar
// and every item gets an "Auto-answer" button. Never shown without ?dev=1.
const DEV = new URLSearchParams(window.location.search).get("dev") === "1";

// Dev mode only: ?format=write|choose|both forces the Represent format (flows that
// support it; exponential is always "both"). Ignored without ?dev=1 or if misspelled.
const FORMATS = ["write", "choose", "both", "random"];
const FORMAT_OVERRIDE = (() => {
  if (!DEV) return null;
  const format = new URLSearchParams(window.location.search).get("format");
  if (format && !FORMATS.includes(format)) console.warn(`?format=${format} ignored; use one of ${FORMATS.join(", ")}`);
  return FORMATS.includes(format) ? format : null;
})();

// Keep generating until the params pass every check (with a safety limit)
function generateValidParams(concept) {
  let lastReasons = [];
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const params = concept.generateParams();
    const result = validateParams(concept, params);
    if (result.valid) return params;
    lastReasons = result.reasons;
  }
  throw new Error(`Could not generate valid params: ${lastReasons.join("; ")}`);
}

// Labels like { x: "Games played", y: "Total points" } for the current story
function currentLabels() {
  const { concept, interest, params } = state;
  if (!concept || !interest || !params) return undefined;
  const values = concept.storyValues ? concept.storyValues(params) : params;
  return getScenario(concept.id, interest, values.variant)?.labels;
}

// Show or hide a section of index.html
function setVisible(id, visible) {
  const section = document.getElementById(id);
  if (section) section.hidden = !visible;
}

// The heart of "linked updates": every view re-renders from the same state
function refreshAll() {
  const focus = rememberFocus(); // the redraw replaces buttons and boxes
  renderConceptPicker(listConcepts(), state.concept?.id, onConceptChosen);
  renderInterestPicker(interests, state.interest, onInterestChosen, onCustomInterest);
  const run = state.flowRun;
  // The step bar is only for concepts with a guided flow; an all-at-once page has no steps
  setVisible("step-sequence", Boolean(run));
  renderSequence(
    state,
    run && {
      status: (i) => stepStatus(run, i),
      canVisit: (i) => canVisit(run, i, DEV),
      onSelect: goToStep,
    }
  );

  if (state.flowRun) refreshFlow();
  else refreshAllAtOnce();
  restoreFocus(focus);
}

// Concepts without a flow (exponential, quadratic): everything at once, as before
function refreshAllAtOnce() {
  const labels = currentLabels();
  for (const id of ["scenario", "representations", "formula", "table", "graph"]) setVisible(id, true);
  setVisible("forms", false); // only the Exponent Rules worksheet uses it
  setVisible("flow", false);
  clearMiniGraphs(); // the flow's small graphs, if we just left a guided concept
  const flowSection = document.getElementById("flow");
  if (flowSection) flowSection.textContent = ""; // no leftover worksheet buttons
  renderScenario(state);
  renderFormula(state, labels);
  renderTable(state, labels);
  renderGraph(state, labels);
  renderNumberLine(state, labels);
}

// Concepts with a flow (linear): show only what the current step allows
function refreshFlow() {
  const labels = currentLabels();
  const shown = visibleRepresentations(state.flowRun, state.step);
  const has = (name) => shown.includes(name);

  // Un-hide BEFORE drawing: JSXGraph cannot draw into a hidden element
  setVisible("scenario", has("story"));
  setVisible("formula", has("formula"));
  setVisible("table", false); // the full table would give away the answers
  setVisible("forms", has("forms"));
  setVisible("representations", has("formula") || has("forms"));
  setVisible("graph", has("graph"));
  setVisible("number-line", false);
  setVisible("flow", true);

  if (has("story")) renderScenario(state, { showQuestion: false, guided: true }); // question asked later, in Solve
  if (has("formula")) renderFormula(state, labels);
  if (has("forms")) renderForms(state);
  // e.g. after the Solve answer: mark that point and switch to the graph-reading view
  if (has("graph")) renderGraph(state, labels, { highlight: graphHighlightFor(state.flowRun, state.step) });
  renderFlow(state, {
    onAnswer, onAnswers, onHint, onReveal, onSkip, onNext, onBack,
    onNewScenario: newScenario, // the button on the "Worksheet complete!" card
    ...(DEV && { onAutoAnswer }), // the view shows Auto-answer buttons only when this exists
  });
}

// Build a fresh worksheet for the current params (or clear it for concepts without a flow)
function startFlow() {
  const { concept, params, interest } = state;
  if (!concept.flow) {
    setState({ flowRun: null, step: 0 });
    return;
  }
  const values = concept.storyValues ? concept.storyValues(params) : params;
  const scenario = getScenario(concept.id, interest, values.variant);
  const settings = FORMAT_OVERRIDE ? { representFormat: FORMAT_OVERRIDE } : undefined;
  setState({ flowRun: createRun(concept.flow, concept, params, { scenario, values, settings }), step: 0 });
  record([startEntry(state.flowRun, { concept: concept.id, interest, params })]);
}

// Keep every answer, hint request, revealed answer and skip in the log (future research data)
function record(entries) {
  for (const entry of entries) {
    if (!entry) continue;
    state.responses.push(entry);
    console.log("response:", entry);
  }
}

function onAnswer(itemId, answer) {
  record([submitAnswer(state.flowRun, state.step, itemId, answer).entry]);
  refreshAll();
}

// Several answers at once (a table with one Check button)
function onAnswers(pairs) {
  record(submitGroup(state.flowRun, state.step, pairs).entries);
  refreshAll();
}

// Dev mode only: submit the correct answer for an item (all open cells, for a table).
// Logged with dev: true so test runs can be filtered out of research data.
function onAutoAnswer(itemIds) {
  if (!DEV) return;
  const run = state.flowRun;
  const items = itemIds
    .map((id) => run.steps[state.step].items.find((it) => it.id === id))
    .filter((it) => it && !run.progress[it.id]?.done);
  if (items.length === 0) return;
  const pairs = items.map((it) => [it.id, autoAnswerFor(it)]);
  // Table cells go through submitGroup, like the table's own Check button
  const entries = items[0].group
    ? submitGroup(run, state.step, pairs).entries
    : pairs.map(([id, answer]) => submitAnswer(run, state.step, id, answer).entry);
  record(entries.filter(Boolean).map((entry) => ({ ...entry, dev: true })));
  refreshAll();
}

function onHint(itemId) {
  record([requestHint(state.flowRun, state.step, itemId).entry]);
  refreshAll();
}

function onReveal(itemId) {
  record([revealAnswer(state.flowRun, state.step, itemId).entry]);
  refreshAll();
}

// Jump to a step (Next, Back, or a click in the step bar)
function goToStep(index) {
  const run = state.flowRun;
  if (!run || index < 0 || index >= run.steps.length) return;
  markVisited(run, index);
  setState({ step: index });
  refreshAll();
}

function onNext() {
  if (!canMoveOn(state.flowRun, state.step)) return;
  goToStep(nextStep(state.step));
  document.getElementById("step-sequence")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function onBack() {
  goToStep(previousStep(state.step));
}

// "Skip for now": mark the step and move on (on the last step, just mark it)
function onSkip() {
  record([skipStep(state.flowRun, state.step).entry]);
  if (state.step < state.flowRun.steps.length - 1) onNext();
  else refreshAll();
}

function newScenario() {
  if (!state.concept) return;
  try {
    setState({ params: generateValidParams(state.concept) });
  } catch (err) {
    console.error(err);
    return;
  }
  startFlow(); // a new scenario (or concept, or interest) always starts again at step 1
  refreshAll();
}

function onInterestChosen(interestId) {
  setState({ interest: interestId });
  newScenario();
}

function onConceptChosen(conceptId) {
  setState({ concept: getConcept(conceptId) });
  newScenario();
}

function onCustomInterest(text) {
  setState({ interest: text });
  newScenario();
}

// ---------- demo sign-in (auth/authClient.js, views/signIn.js) ----------

// "Hi, name" and a Sign out button in the header (nothing for ?dev=1 without a user)
function renderUserBar(user) {
  const bar = document.getElementById("user-bar");
  if (!bar) return;
  bar.textContent = "";
  bar.hidden = !user;
  if (!user) return;
  const greeting = document.createElement("span");
  greeting.className = "user-greeting";
  greeting.textContent = `Hi, ${user.name}`;
  const out = document.createElement("button");
  out.type = "button";
  out.className = "btn btn-small btn-secondary";
  out.textContent = "Sign out";
  out.addEventListener("click", async () => {
    await signOut();
    showSignIn();
  });
  bar.append(greeting, out);
}

function showSignIn() {
  renderUserBar(null);
  setVisible("app", false);
  setVisible("signin", true);
  renderSignIn({ onSignedIn: (user) => enterApp(user, true) });
  document.getElementById("si-email")?.focus();
}

function enterApp(user, moveFocus = false) {
  setVisible("signin", false);
  setVisible("app", true);
  renderUserBar(user);
  if (state.concept) refreshAll(); // the graph can only be drawn now that the app is visible
  if (moveFocus) document.getElementById("app-title")?.focus();
}

async function init() {
  // The sign-in screen comes first. ?dev=1 skips it.
  const user = currentUser();
  if (user || DEV) enterApp(user);
  else showSignIn();

  try {
    await initGraphing();
  } catch (err) {
    console.warn("Graphing unavailable, continuing without graphs:", err.message);
  }

  setState({ concept: getConcept("linear-equation") }); // opens on the guided linear flow

  document.getElementById("new-scenario-btn")?.addEventListener("click", newScenario);
  
  const graphBtn = document.getElementById("graph-mode-btn");
  graphBtn?.addEventListener("click", () => {
    setState({ graphInteractive: !state.graphInteractive });
    graphBtn.textContent = state.graphInteractive ? "Lock the graph" : "Explore the graph";
    refreshAll(); // redraws the graph with everything it needs (labels, highlighted point)
  });
  
  onInterestChosen(interests[0].id); // start with the first interest so the page isn't empty
}

init();



  