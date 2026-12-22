/*
  formulaHelper.js — a small mascot button fixed in a corner. Click opens a
  speech-bubble panel of formula reference cards for the CURRENT step; click again
  closes it. A card is the formula (KaTeX) plus one or two plain sentences about
  what each letter means — never an answer.

  Which cards are allowed on each step comes from the flow itself: every step in
  js/flows/*.js lists `helperCards` (an array of card ids). The concept's own
  concept.formulaCards(params) returns the full set; this view just filters it down
  to the ids the current step allows. A concept or step with none configured shows
  no cards, which is the safe default (no accidental leak).

  GENERIC: knows nothing about any one concept beyond calling formulaCards(). Reuses
  the mascot from views/mascot.js. Builds its DOM once (so opening/closing survives
  the redraws every answer triggers) and only updates content afterwards.

  Draws into #formula-helper in index.html. Calls handlers.onOpen(stepId) each time
  the panel is opened and handlers.onClose(stepId) each time it is closed, so main.js
  can log both (research data, via core/researchLog.js logHelper()).
*/

import { createMascot } from "./mascot.js";
import { renderMath, renderTextWithMath } from "./mathRender.js";
import { formulaKnown } from "../core/flowEngine.js";

const OPEN_LINES = [
  "Formula delivery! No answers inside, I checked.",
  "Here's your toolbox. Choose wisely.",
  "Formulas, fresh and answer-free.",
  "Psst — just the tools, none of the solutions.",
];
const TRANSFER_LINES = ["Everything's here. Your turn to pick the right tool!"];

let built = false;
let open = false;
let handlersRef = null;
let currentStepId = null;
let peekTimer = null;
let els = {};
let mascot = null;
// One-time pulse the first time the helper has cards to show on a given step, keyed by
// "conceptId:stepId" so switching concepts doesn't suppress it, and revisiting the same
// step later (or a new scenario) doesn't repeat it.
const pulsedSteps = new Set();

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function prefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// setTimeout that never keeps a Node test process alive (unref is a no-op in browsers,
// where a timer isn't expected to block anything anyway)
function later(fn, ms) {
  const t = setTimeout(fn, ms);
  t?.unref?.();
  return t;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The occasional idle "peek": a brief lean, never while reduced motion is on
function schedulePeek() {
  clearTimeout(peekTimer);
  if (open || prefersReducedMotion()) return;
  const delay = 8000 + Math.random() * 10000;
  peekTimer = later(() => {
    if (open) return schedulePeek();
    mascot.setPeeking(true);
    later(() => mascot.setPeeking(false), 1400);
    schedulePeek();
  }, delay);
}

function closePanel() {
  if (!open) return;
  open = false;
  els.panel.hidden = true;
  els.button.setAttribute("aria-expanded", "false");
  handlersRef?.onClose?.(currentStepId);
  // Focus the button FIRST: its own "focus" listener would otherwise switch the
  // mascot to "wave" and immediately cover up the salute set right after it.
  els.button.focus();
  mascot.setMascotState("salute");
  later(() => mascot.setMascotState("idle"), 500);
  schedulePeek();
}

function openPanel() {
  if (open) return;
  open = true;
  clearTimeout(peekTimer);
  mascot.setPeeking(false);
  els.panel.hidden = false;
  els.button.setAttribute("aria-expanded", "true");
  mascot.setMascotState("happy");
  later(() => mascot.setMascotState("idle"), 500);
  handlersRef?.onOpen?.(currentStepId);
  renderLine();
  // Focus moves into the panel so a keyboard user lands somewhere useful
  (els.panel.querySelector(".formula-helper-close") ?? els.panel).focus();
}

function togglePanel() {
  (open ? closePanel : openPanel)();
}

function renderLine() {
  els.line.textContent = currentStepId === "transfer" ? pick(TRANSFER_LINES) : pick(OPEN_LINES);
}

function renderCard(card) {
  const node = el("div", "formula-card");
  const math = el("div", "formula-card-math");
  renderMath(math, card.latex, true);
  node.appendChild(math);
  for (const sentence of card.sentences) {
    node.appendChild(mathText("p", "formula-card-sentence", sentence));
  }
  return node;
}

function mathText(tag, className, text) {
  const node = el(tag, className);
  renderTextWithMath(node, text);
  return node;
}

function build() {
  built = true;
  const container = document.getElementById("formula-helper");
  if (!container) return;
  container.textContent = "";

  const root = el("div", "formula-helper");
  const { node: mascotNode, setMascotState, setPeeking } = createMascot("idle");
  mascot = { setMascotState, setPeeking };

  const button = el("button", "formula-helper-btn");
  button.type = "button";
  button.id = "formula-helper-btn";
  button.setAttribute("aria-haspopup", "true");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "formula-helper-panel");
  button.setAttribute("aria-label", "Formula helper");
  button.appendChild(mascotNode);
  const hint = el("span", "formula-helper-hint", "Need a formula?");
  hint.setAttribute("aria-hidden", "true");
  button.appendChild(hint);
  button.addEventListener("click", togglePanel);
  button.addEventListener("mouseenter", () => { if (!open) setMascotState("wave"); });
  button.addEventListener("mouseleave", () => { if (!open) setMascotState("idle"); });
  button.addEventListener("focus", () => { if (!open) setMascotState("wave"); });
  button.addEventListener("blur", () => { if (!open) setMascotState("idle"); });

  const panel = el("div", "formula-helper-panel");
  panel.id = "formula-helper-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Formula helper");
  panel.hidden = true;
  panel.tabIndex = -1;

  // The line and the close button share a header row (flex, not overlapping text):
  // the line wraps in its own column, the close button keeps its own fixed space.
  const header = el("div", "formula-helper-header");
  const line = el("p", "formula-helper-line");
  const closeBtn = el("button", "formula-helper-close", "Close ×");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.addEventListener("click", closePanel);
  header.append(line, closeBtn);

  const cards = el("div", "formula-helper-cards");

  panel.append(header, cards);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePanel();
  });

  root.append(button, panel);
  container.appendChild(root);

  els = { root, button, panel, line, cards };
  schedulePeek();

  // Click (or tap) anywhere outside the helper closes it, same as Escape
  document.addEventListener("click", (event) => {
    if (open && !els.root.contains(event.target)) closePanel();
  });
}

/*
  state.flowRun / state.step give the current step; state.concept.formulaCards()
  gives the full card set. Hidden entirely for a concept without a flow (there is
  no per-step restriction to apply, so nothing is safe to show automatically).

  options.labels: the story's { x, y } labels (from main.js's currentLabels()), passed
  to formulaCards() so a solved card's sentences can say "games played" instead of "x".
*/
export function updateFormulaHelper(state, options) {
  handlersRef = options;
  if (!built) build();
  if (!els.root) return;

  const run = state.flowRun;
  const step = run?.steps?.[state.step];
  const show = Boolean(run && step && state.concept?.formulaCards);
  els.root.hidden = !show;
  if (!show) {
    if (open) closePanel();
    return;
  }

  currentStepId = step.id;
  const solved = formulaKnown(run);
  const all = state.concept.formulaCards(state.params, { solved, labels: options?.labels }) ?? [];
  const allowed = new Set(step.helperCards ?? []);
  const cards = all.filter((c) => allowed.has(c.id));

  els.cards.textContent = "";
  for (const card of cards) els.cards.appendChild(renderCard(card));
  if (open) renderLine(); // keep the line in sync if the step changed while open

  // A little pulse draws the eye the first time there's something to find on a step
  const pulseKey = `${state.concept.id}:${step.id}`;
  if (cards.length > 0 && !open && !pulsedSteps.has(pulseKey)) {
    pulsedSteps.add(pulseKey);
    els.button.classList.remove("is-pulsing");
    void els.button.offsetWidth; // restart the animation if it's already mid-run
    els.button.classList.add("is-pulsing");
    later(() => els.button.classList.remove("is-pulsing"), 1600);
  }
}
