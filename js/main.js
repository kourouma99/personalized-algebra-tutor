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
  stepTotals,
  worksheetState,
  isStepComplete,
  startEntry,
  isItemDone,
  visibleItems,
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
import * as researchLog from "./core/researchLog.js";
import { renderSignIn } from "./views/signIn.js";
import { renderUserBar } from "./views/userBar.js";
import { updateFormulaHelper } from "./views/formulaHelper.js";

// Send the research log to the server in the background (localStorage stays the offline
// fallback queue, and is still what entries()/export read from — see serverStorageAdapter).
researchLog.setStorage(researchLog.serverStorageAdapter());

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
      steps: run.steps.map((s) => s.id), // a flow may use fewer than all six (e.g. Exponent Rules)
      status: (i) => stepStatus(run, i),
      canVisit: (i) => canVisit(run, i, DEV),
      onSelect: goToStep,
    }
  );

  if (state.flowRun) refreshFlow();
  else refreshAllAtOnce();
  updateFormulaHelper(state, { labels: currentLabels(), onOpen: onFormulaHelperOpen, onClose: onFormulaHelperClose });
  restoreFocus(focus);
  researchLog.sync(); // what is on screen now is what the clocks time from here
}

// Research data: one log entry each time the student opens or closes the formula helper
// (the entry carries the step it happened on)
const onFormulaHelperOpen = () => researchLog.logHelper("formula", true);
const onFormulaHelperClose = () => researchLog.logHelper("formula", false);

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
    onAnswer, onAnswers, onHint, onReveal, onSkip, onBack,
    onNext: () => onNext("next"),
    onNewScenario: () => newScenario("complete_card"), // the button on the "Worksheet complete!" card
    ...(DEV && { onAutoAnswer }), // the view shows Auto-answer buttons only when this exists
  });
}

// Build a fresh worksheet for the current params (or clear it for concepts without a flow)
function startFlow(reason) {
  const { concept, params, interest } = state;
  if (!concept.flow) {
    setState({ flowRun: null, step: 0 });
    record([{ type: "new_scenario", reason, concept: concept.id, interest, params }]);
    return;
  }
  const values = concept.storyValues ? concept.storyValues(params) : params;
  const scenario = getScenario(concept.id, interest, values.variant);
  const settings = FORMAT_OVERRIDE ? { representFormat: FORMAT_OVERRIDE } : undefined;
  logWorksheetState(reason); // the worksheet being replaced: how far the student got
  const run = createRun(concept.flow, concept, params, { scenario, values, settings });
  run.logContext = { concept: concept.id, interest: shortText(interest) }; // so its end state is logged under ITS concept
  setState({ flowRun: run, step: 0 });
  record([startEntry(state.flowRun, { concept: concept.id, interest, params, reason })]);
}

// Keep every answer, hint request, revealed answer and skip in the research log
// (core/researchLog.js adds the session, codes, timing and the rest of the context)
function record(entries) {
  for (const entry of entries) {
    if (!entry) continue;
    const stored = researchLog.log(entry);
    state.responses.push(stored);
    console.log("response:", stored);
  }
}

// Research data about the worksheet as a whole. Every one of these is wrapped so that a problem
// in logging can never break the page (the log's storage is already fault-tolerant if the server is down).
function safely(fn) {
  try {
    return fn();
  } catch (err) {
    console.warn("Research logging skipped:", err.message);
    return undefined;
  }
}

// Each step's status (completed, skipped, skipped_then_completed, unfinished, not_reached).
// Only logged when it changed since the last one for this worksheet.
function logWorksheetState(reason) {
  safely(() => {
    const run = state.flowRun;
    if (!run || !state.session) return;
    const snapshot = worksheetState(run);
    const key = JSON.stringify(snapshot);
    if (run.lastLoggedState === key) return;
    run.lastLoggedState = key;
    researchLog.log({ type: "worksheet_state", reason, ...run.logContext, ...snapshot });
  });
}

// After an answer, reveal or auto-answer: did a skipped step just get finished? Is the worksheet done?
function checkProgress() {
  safely(() => {
    const run = state.flowRun;
    if (!run) return;
    const i = state.step;
    run.loggedSkipCompleted ??= [];
    if (run.skipped.includes(i) && isStepComplete(run, i) && !run.loggedSkipCompleted.includes(i)) {
      run.loggedSkipCompleted.push(i);
      const { attempts, hintsUsed } = stepTotals(run, i);
      researchLog.log({ type: "skip_completed", attempts, hintsUsed });
    }
    if (run.steps.every((_, k) => isStepComplete(run, k))) logWorksheetState("complete");
  });
}

function onAnswer(itemId, answer) {
  record([submitAnswer(state.flowRun, state.step, itemId, answer).entry]);
  checkProgress();
  refreshAll();
}

// Several answers at once (a table with one Check button)
function onAnswers(pairs) {
  record(submitGroup(state.flowRun, state.step, pairs).entries);
  checkProgress();
  refreshAll();
}

// Dev mode only: submit the correct answer for an item (all open cells, for a table).
// Logged with auto: true (and every entry has dev: true in dev mode) so test runs can be filtered out.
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
  record(entries.filter(Boolean).map((entry) => ({ ...entry, auto: true })));
  checkProgress();
  refreshAll();
}

function onHint(itemId) {
  record([requestHint(state.flowRun, state.step, itemId).entry]);
  refreshAll();
}

function onReveal(itemId) {
  record([revealAnswer(state.flowRun, state.step, itemId).entry]);
  checkProgress();
  refreshAll();
}

// Jump to a step (Next, Back, or a click in the step bar)
function goToStep(index, method = "step_bar") {
  const run = state.flowRun;
  if (!run || index < 0 || index >= run.steps.length) return;
  if (index !== state.step) {
    // logged before the move, so the entry's step and time belong to the step being left
    researchLog.log({
      type: "step_nav",
      method,
      fromStep: run.steps[state.step].id,
      toStep: run.steps[index].id,
      fromIndex: state.step,
      toIndex: index,
    });
    safely(() => {
      // leaving a step with parts unanswered (a "skip" is logged by its own skip event)
      const leaving = state.step;
      if (method !== "skip" && !isStepComplete(run, leaving)) {
        const { attempts, hintsUsed, unanswered, total } = stepTotals(run, leaving);
        researchLog.log({ type: "step_leave_unfinished", method, unanswered, total, attempts, hintsUsed });
      }
      // coming back to a step that was skipped or left unfinished
      if (run.visited.includes(index) && !isStepComplete(run, index)) {
        const { attempts, hintsUsed, unanswered } = stepTotals(run, index);
        researchLog.log({
          type: "step_return",
          method,
          status: run.skipped.includes(index) ? "skipped" : "unfinished",
          toStep: run.steps[index].id,
          unanswered,
          attempts,
          hintsUsed,
        });
      }
    });
  }
  markVisited(run, index);
  setState({ step: index });
  refreshAll();
}

function onNext(method = "next") {
  if (!canMoveOn(state.flowRun, state.step)) return;
  goToStep(nextStep(state.step), method);
  document.getElementById("step-sequence")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function onBack() {
  goToStep(previousStep(state.step), "back");
}

// "Skip for now": mark the step and move on (on the last step, just mark it)
function onSkip() {
  record([skipStep(state.flowRun, state.step).entry]);
  if (state.step < state.flowRun.steps.length - 1) onNext("skip");
  else refreshAll();
}

function newScenario(reason = "button") {
  if (!state.concept) return;
  try {
    setState({ params: generateValidParams(state.concept) });
  } catch (err) {
    console.error(err);
    return;
  }
  startFlow(reason); // a new scenario (or concept, or interest) always starts again at step 1
  refreshAll();
}

function onInterestChosen(interestId, reason = "interest") {
  const from = state.interest;
  setState({ interest: interestId });
  if (reason !== "initial") researchLog.log({ type: "interest_change", from: shortText(from), to: shortText(interestId), custom: false });
  newScenario(reason);
}

function onConceptChosen(conceptId) {
  const from = state.concept?.id ?? null;
  setState({ concept: getConcept(conceptId) });
  researchLog.log({ type: "concept_change", from, to: conceptId });
  newScenario("concept");
}

function onCustomInterest(text) {
  const from = state.interest;
  setState({ interest: text });
  researchLog.log({ type: "interest_change", from: shortText(from), to: shortText(text), custom: true });
  newScenario("interest");
}

// Typed text kept short (it is a custom interest, and could be anything)
function shortText(value) {
  return value === null || value === undefined ? null : String(value).slice(0, 80);
}

// What is on screen, for the context of every research log entry (core/researchLog.js)
function describeScreen() {
  const { concept, interest, params, flowRun, step } = state;
  const values = concept && params && concept.storyValues ? concept.storyValues(params) : params;
  const open = flowRun ? visibleItems(flowRun, step).filter((it) => !isItemDone(flowRun, it.id)) : [];
  return {
    concept: concept?.id ?? null,
    interest: shortText(interest),
    customInterest: Boolean(interest) && !interests.some((i) => i.id === interest),
    variant: values?.variant ?? null,
    representFormat: flowRun?.steps[0]?.logFields?.representFormat ?? null,
    stepIndex: flowRun ? step : null,
    step: flowRun?.steps[step]?.id ?? null,
    activeItems: open.map((it) => it.id),
  };
}

// Called once the student has signed in (js/views/signIn.js). Everything the app
// needs state-wise (concept, interest, scenario) is set up fresh here.
// Downloads the research log as CSV (opens in Excel) and JSON, with today's date in the file names
function exportResearchLog() {
  researchLog.flush();
  const day = new Date().toISOString().slice(0, 10);
  download(`research-log-${day}.csv`, researchLog.exportCsv(), "text/csv;charset=utf-8");
  download(`research-log-${day}.json`, researchLog.exportJson(), "application/json");
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let wired = false; // the page's buttons are hooked up (done on the first sign-in only)

// "Sign out": ends the research session and goes back to the sign-in screen,
// so the next student starts a fresh session
function signOutNow() {
  logWorksheetState("sign_out");
  researchLog.endSession("sign_out");
  setState({ session: null });
  renderUserBar({ session: null });
  setVisible("app", false);
  setVisible("sign-in-screen", true);
  renderSignIn(startApp);
  document.querySelector('#sign-in-screen [aria-label="Class code"]')?.focus();
}

async function startApp(session) {
  setState({ session, responses: [] }); // class code + student code; nothing sensitive

  // The research session starts at sign-in. Its class and student codes are the ones typed there.
  researchLog.setContext(describeScreen);
  researchLog.setParticipant(session);
  researchLog.startSession({ dev: DEV });

  setVisible("sign-in-screen", false);
  document.getElementById("app")?.removeAttribute("hidden");
  renderUserBar({
    session,
    onSignOut: signOutNow,
    // the research export is for developers (?dev=1) and teacher codes only, never students
    researchTools: DEV || session.teacher ? { count: () => researchLog.entries().length, onExport: exportResearchLog, onClear: () => researchLog.clearLog() } : null,
  });

  if (!wired) {
    // once only: the next student to sign in uses the same page
    wired = true;
    try {
      await initGraphing();
    } catch (err) {
      console.warn("Graphing unavailable, continuing without graphs:", err.message);
    }

    document.getElementById("new-scenario-btn")?.addEventListener("click", () => newScenario("button"));

    const graphBtn = document.getElementById("graph-mode-btn");
    graphBtn?.addEventListener("click", () => {
      setState({ graphInteractive: !state.graphInteractive });
      graphBtn.textContent = state.graphInteractive ? "Lock the graph" : "Explore the graph";
      refreshAll(); // redraws the graph with everything it needs (labels, highlighted point)
    });
  }

  // a fresh start for every student
  setState({ concept: getConcept("linear-equation"), graphInteractive: false, flowRun: null }); // opens on the guided linear flow
  const graphBtn = document.getElementById("graph-mode-btn");
  if (graphBtn) graphBtn.textContent = "Explore the graph";

  onInterestChosen(interests[0].id, "initial"); // start with the first interest so the page isn't empty
}

function init() {
  // Leaving early: save where the student got to. "hidden" covers a tab switch or a phone closing
  // the browser (pagehide may never fire there); the log's own flush sends it with keepalive.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    logWorksheetState("hidden");
    safely(() => researchLog.flush());
  });
  window.addEventListener("pagehide", () => {
    logWorksheetState("pagehide");
    researchLog.endSession("pagehide");
  });
  renderSignIn(startApp);
}

init();



  