/*
  flowView.js — draws the current step of a guided flow (the worksheet).

  GENERIC view: it draws whatever items the flow defines (multiple choice,
  number boxes, the two-box equation, tables) and never checks answers itself.
  When the student answers, asks for a hint, asks for the answer, or skips,
  it calls back to main.js, which asks core/flowEngine.js and then redraws.
  Text goes in with textContent, math through views/mathRender.js.

  Draws into #flow in index.html.
*/

import { stepInfo } from "../core/sequence.js";
import {
  getProgress,
  isStepComplete,
  isStepSkipped,
  canMoveOn,
  canRevealAnswer,
  canAnswerAgain,
  referenceTable,
  visibleItems,
  HINTS_BEFORE_ANSWER,
} from "../core/flowEngine.js";
import { renderMath, renderTextWithMath } from "./mathRender.js";
import { renderMiniGraphs, renderReadingGraph, clearMiniGraphs } from "./graph.js";
import { LINES, lineFor } from "./feedbackText.js";

// For views/focus.js: `key` names a control across redraws
function keyed(node, key) {
  node.dataset.focusKey = key;
  return node;
}

// For views/focus.js: marks one question (or table) and whether it is finished
function unit(node, id, done) {
  node.dataset.unit = id;
  if (done) node.dataset.done = "true";
  return node;
}

// Small graphs to draw once the step is on the page (JSXGraph needs the elements to exist)
let pendingGraphs = [];
let pendingReadingGraphs = []; // the one Solve graph, drawn inside the graph-reading question

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function mathText(tag, className, text) {
  const node = el(tag, className);
  renderTextWithMath(node, text);
  return node;
}

function button(label, className, onClick, type = "button") {
  const b = el("button", className, label);
  b.type = type;
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

// A short confetti burst (CSS only; hidden when the student prefers reduced motion)
function confetti() {
  const burst = el("span", "confetti");
  burst.setAttribute("aria-hidden", "true");
  const pieces = 14;
  for (let i = 0; i < pieces; i++) {
    const piece = el("i");
    const angle = (2 * Math.PI * i) / pieces;
    const distance = 36 + Math.random() * 40;
    piece.style.setProperty("--dx", `${Math.round(Math.cos(angle) * distance)}px`);
    piece.style.setProperty("--dy", `${Math.round(Math.sin(angle) * distance)}px`);
    piece.style.setProperty("--turn", `${Math.round(Math.random() * 360)}deg`);
    burst.appendChild(piece);
  }
  return burst;
}

function celebrate(node) {
  node.classList.add("is-fresh");
  node.appendChild(confetti());
}

// Which "try again" lines fit this question
function wrongPool(item, step) {
  if (item.readingGraph || item.display === "graphs") return LINES.wrongGraph;
  if (item.id === "notice-slope") return LINES.wrongSlope;
  if (step.tables || step.referenceTable) return LINES.wrongTable;
  return LINES.wrong;
}

// The short message under an item. A wrong answer only says "try again";
// help is given when the student asks for it (see helpNode).
// The wording is picked from views/feedbackText.js, once per answer.
function feedbackNode(feedback, wrong = LINES.wrong) {
  const node = el("p", "flow-feedback");
  node.setAttribute("role", "status"); // screen readers announce the result
  if (!feedback) return node;

  node.classList.add(`is-${feedback.kind}`);
  if (feedback.kind === "correct") {
    const { line, fresh } = lineFor(feedback, feedback.again ? LINES.again : LINES.correct);
    renderTextWithMath(node, feedback.exactText ? `${line} Exact value: ${feedback.exactText}` : line);
    if (fresh) celebrate(node);
  }
  if (feedback.kind === "wrong-again") {
    node.classList.add("is-wrong");
    node.textContent = lineFor(feedback, LINES.wrongAgain).line;
  }
  if (feedback.kind === "invalid") node.textContent = "Type a number, like 12, -3, 2.5 or 12/7.";
  if (feedback.kind === "wrong") node.textContent = lineFor(feedback, wrong).line;
  if (feedback.kind === "revealed") {
    renderTextWithMath(node, `The answer is ${feedback.answerText}. ${lineFor(feedback, LINES.revealed).line}`);
  }
  return node;
}

// Hints shown so far, then "Need a hint?" (available from the start) or "Show answer"
function helpNode(item, progress, run, handlers) {
  const wrap = el("div", "flow-help");
  progress.hints.forEach((text, i) => {
    wrap.appendChild(mathText("p", "flow-hint", `Hint ${i + 1}: ${text}`));
  });
  if (progress.done) return wrap;

  const available = Math.min(item.hints?.length ?? 0, HINTS_BEFORE_ANSWER);
  if (progress.hints.length < available) {
    wrap.appendChild(keyed(button("Need a hint?", "btn-link", () => handlers.onHint(item.id)), `help:${item.group ?? item.id}`));
  } else if (canRevealAnswer(run, item.id, item)) {
    wrap.appendChild(keyed(button("Show answer", "btn-link", () => handlers.onReveal(item.id)), `help:${item.group ?? item.id}`));
  }
  return wrap;
}

// Dev mode only (handlers.onAutoAnswer exists only with ?dev=1): fills in the right answer
function devButton(itemIds, run, handlers) {
  if (!handlers.onAutoAnswer) return null;
  if (itemIds.every((id) => getProgress(run, id).done)) return null;
  const b = button("Auto-answer", "btn-dev", () => handlers.onAutoAnswer(itemIds));
  b.title = "Dev mode: submit the correct answer";
  return keyed(b, `dev:${itemIds.join()}`);
}

// Appends the dev button (if any) to a form or item wrapper
function withDev(node, itemIds, run, handlers) {
  const dev = devButton(itemIds, run, handlers);
  if (dev) node.appendChild(dev);
  return node;
}

function numberInput(label, value, keyboard = "decimal") {
  const input = el("input", "flow-input");
  input.type = "text";
  input.inputMode = keyboard; // "decimal": number keyboard on phones, but still allows "/"
  input.autocomplete = "off";
  input.setAttribute("aria-label", label);
  if (typeof value === "string") input.value = value;
  return input;
}

function checkButton(id, disabled) {
  const b = button("Check", "btn btn-small", null, "submit");
  b.disabled = disabled;
  return keyed(b, `check:${id}`);
}

// "(x)" after a column name, kept together so it never breaks across two lines
function bracketed(symbol) {
  const wrap = el("span", "nowrap");
  wrap.append(document.createTextNode("("), symbol, document.createTextNode(")"));
  return wrap;
}

// ---------- item types ----------

// Choice where every option is a small graph (option.graph = params for that line)
function renderGraphChoice(item, progress, run, handlers, step) {
  const wrap = unit(el("div", "flow-item"), item.id, progress.done);
  wrap.appendChild(mathText("p", "flow-prompt", item.prompt));

  const grid = el("div", "flow-graph-choices");
  const ids = [];
  item.options.forEach((option, i) => {
    const card = el("div", "flow-graph-option");
    const pickedWrong = progress.wrongKeys.includes(option.key);
    const disabled = progress.done || pickedWrong;
    if (pickedWrong) card.classList.add("is-wrong");
    if (progress.done && item.check(option.key)) card.classList.add("is-correct");

    const surface = el("div", "flow-mini-graph");
    surface.id = `mini-${item.id}-${i}`;
    surface.setAttribute("aria-hidden", "true"); // the button below names the option
    ids.push(surface.id);

    const pickButton = keyed(button(option.text, "flow-choice"), `choice:${item.id}:${option.key}`);
    pickButton.disabled = disabled;
    // Clicking the graph or its button picks it (the button's click bubbles up here)
    card.addEventListener("click", () => {
      if (!disabled) handlers.onAnswer(item.id, option.key);
    });

    card.append(surface, pickButton);
    grid.appendChild(card);
  });
  const paramsList = item.options.map((o) => o.graph);
  pendingGraphs.push({ ids, paramsList, fitList: item.graphFit ?? paramsList });

  wrap.append(grid, feedbackNode(progress.feedback, wrongPool(item, step)), helpNode(item, progress, run, handlers));
  return withDev(wrap, [item.id], run, handlers);
}

function renderChoice(item, progress, run, handlers, step) {
  if (item.display === "graphs") return renderGraphChoice(item, progress, run, handlers, step);
  const wrap = unit(el("div", "flow-item"), item.id, progress.done);
  wrap.appendChild(mathText("p", "flow-prompt", item.prompt));

  const choices = el("div", "flow-choices");
  for (const option of item.options) {
    const b = button("", "flow-choice", () => handlers.onAnswer(item.id, option.key));
    renderTextWithMath(b, option.text);
    keyed(b, `choice:${item.id}:${option.key}`);
    const pickedWrong = progress.wrongKeys.includes(option.key);
    if (pickedWrong) b.classList.add("is-wrong");
    if (progress.done && item.check(option.key)) b.classList.add("is-correct");
    b.disabled = progress.done || pickedWrong;
    choices.appendChild(b);
  }

  wrap.append(choices, feedbackNode(progress.feedback, wrongPool(item, step)), helpNode(item, progress, run, handlers));
  return withDev(wrap, [item.id], run, handlers);
}

function renderNumber(item, progress, run, handlers, step) {
  const form = unit(el("form", "flow-item"), item.id, progress.done);
  const row = el("div", "flow-row");
  const input = keyed(numberInput("Your answer", progress.lastAnswer, item.keyboard), `input:${item.id}`);
  // Still open after a correct answer (try another form); locked only after "Show answer"
  const locked = progress.done && !canAnswerAgain(item, progress);
  input.disabled = locked;
  if (progress.done) input.dataset.done = "true"; // so the cursor goes to the next open box
  row.append(input, checkButton(item.id, locked));

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // stops the page from reloading
    handlers.onAnswer(item.id, input.value);
  });
  form.appendChild(mathText("p", "flow-prompt", item.prompt));
  // Graph-reading question: the one Solve graph between the question and the box,
  // with the answer point highlighted
  if (item.readingGraph) {
    const surface = el("div", "flow-reading-graph");
    surface.id = `reading-${item.id}`;
    surface.setAttribute("role", "img");
    surface.setAttribute("aria-label", "Graph of the line with the answer point marked and a fine grid");
    form.appendChild(surface);
    pendingReadingGraphs.push({ id: surface.id, params: item.readingGraph.params, highlight: item.readingGraph.highlight });
  }
  const feedback = feedbackNode(progress.feedback, wrongPool(item, step));
  // an answer that is not a number (e.g. a typed rule like m + n) has its own "unreadable" message
  if (progress.feedback?.kind === "invalid" && item.invalidText) feedback.textContent = item.invalidText;
  form.append(row, feedback, helpNode(item, progress, run, handlers));
  return withDev(form, [item.id], run, handlers);
}

// "y = [ ]x + [ ]": one input after each part (item.parts), then item.after if given
function renderPair(item, progress, run, handlers, step) {
  const form = unit(el("form", "flow-item"), item.id, progress.done);
  const row = el("div", "flow-row flow-equation");
  const last = Array.isArray(progress.lastAnswer) ? progress.lastAnswer : [];
  const locked = progress.done && !canAnswerAgain(item, progress);
  const inputs = item.parts.map((part, i) => {
    const label = el("span");
    renderMath(label, part);
    const ariaLabel = item.partLabels?.[i] ?? (i === 0 ? "Number in front of x" : "Number added");
    const input = numberInput(ariaLabel, last[i] ?? "");
    keyed(input, `input:${item.id}:${i}`);
    input.disabled = locked;
    if (progress.done) input.dataset.done = "true";
    row.append(label, input);
    return input;
  });
  // Optional text after the last box, e.g. ")^x" in y = [ ]( [ ] )^x
  if (item.after) {
    const tail = el("span");
    renderMath(tail, item.after);
    row.appendChild(tail);
  }
  row.appendChild(checkButton(item.id, locked));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    handlers.onAnswer(item.id, inputs.map((input) => input.value));
  });
  form.append(
    mathText("p", "flow-prompt", item.prompt),
    row,
    feedbackNode(progress.feedback, wrongPool(item, step)),
    helpNode(item, progress, run, handlers)
  );
  return withDev(form, [item.id], run, handlers);
}

// The table's single feedback line. A table finished with help from "Show answer"
// gets no celebration.
function tableFeedback(items, run, groupId, wrongXs) {
  const progresses = items.map((it) => getProgress(run, it.id));
  const node = feedbackNode(null);
  if (progresses.every((p) => p.done)) {
    const revealed = progresses.some((p) => p.revealed);
    // the first cell's progress object stands for "this table was finished"
    const { line, fresh } = lineFor(progresses[0], revealed ? LINES.revealed : LINES.correct);
    node.classList.add(revealed ? "is-revealed" : "is-correct");
    node.textContent = run.groupMessages[groupId] ?? (revealed ? `Table complete. ${line}` : line);
    if (fresh && !revealed) celebrate(node);
  } else if (wrongXs.length) {
    const { feedback } = progresses[items.findIndex((it) => it.x === wrongXs[0])];
    node.classList.add("is-wrong");
    node.textContent = `${lineFor(feedback, LINES.wrongTable).line} (check x = ${wrongXs.join(", ")})`;
  }
  return node;
}

// A table where some y cells are inputs. One Check button checks every filled cell.
// Hints are for ONE cell at a time: the first unfinished cell the student got wrong.
function renderTable(table, items, run, groupId, handlers) {
  const allFinished = items.every((it) => getProgress(run, it.id).done);
  const form = unit(el("form", "flow-item"), groupId, allFinished);
  form.appendChild(mathText("p", "flow-prompt", table.prompt));

  const tableEl = el("table", "flow-table");
  const headRow = el("tr");
  for (const v of ["x", "y"]) {
    const th = el("th");
    const symbol = el("span");
    renderMath(symbol, v);
    const name = table.columns[v];
    if (name && name !== v) th.append(document.createTextNode(`${name} `), bracketed(symbol));
    else th.appendChild(symbol); // no story label: just "x"
    headRow.appendChild(th);
  }
  const thead = el("thead");
  thead.appendChild(headRow);

  // Given rows and blank cells are drawn together, sorted by x (x = 0 comes first)
  const rows = [];
  for (const row of table.given) {
    const tr = el("tr");
    tr.append(el("td", "", String(row.x)), el("td", "", String(row.y)));
    rows.push({ x: row.x, tr });
  }

  const inputs = [];
  const wrongXs = [];
  for (const item of items) {
    const progress = getProgress(run, item.id);
    const tr = el("tr");
    const yCell = el("td");
    if (progress.done) {
      // Typed by the student, or shown by "Show answer" / auto-fill
      if (progress.revealed || progress.autoFilled) renderTextWithMath(yCell, item.answerText);
      else yCell.textContent = progress.lastAnswer;
      yCell.classList.add(progress.revealed ? "is-revealed" : progress.autoFilled ? "is-autofilled" : "is-correct");
    } else {
      const input = keyed(numberInput(`y when x = ${item.x}`, progress.lastAnswer), `input:${item.id}`);
      const kind = progress.feedback?.kind;
      if (kind === "wrong" || kind === "invalid") {
        input.classList.add("is-wrong");
        wrongXs.push(item.x);
      }
      inputs.push([item.id, input]);
      yCell.appendChild(input);
    }
    tr.append(el("td", "", String(item.x)), yCell);
    rows.push({ x: item.x, tr });
  }
  const tbody = el("tbody");
  rows.sort((a, b) => a.x - b.x).forEach((r) => tbody.appendChild(r.tr));
  tableEl.append(thead, tbody);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const filled = inputs.filter(([, input]) => input.value.trim() !== "");
    if (filled.length) handlers.onAnswers(filled.map(([id, input]) => [id, input.value]));
  });

  const allDone = inputs.length === 0;
  form.append(tableEl, checkButton(groupId, allDone));

  // One message for the whole table ("Nice, you've got the pattern!" after auto-fill)
  form.appendChild(tableFeedback(items, run, groupId, wrongXs));

  // Help for one cell: the first unfinished cell that has been tried, else the first unfinished one
  const open = items.filter((it) => !getProgress(run, it.id).done);
  const target = open.find((it) => getProgress(run, it.id).attempts > 0) ?? open[0];
  if (target) form.appendChild(helpNode(target, getProgress(run, target.id), run, handlers));
  return withDev(form, items.map((it) => it.id), run, handlers); // all open cells
}

// A table of examples (table.kind === "examples"): each row is an expression, its written-out
// form, and two number boxes (item.row says which row, item.col which column). One Check
// button checks every filled box. Hints are for ONE box at a time, like renderTable.
function renderExamplesTable(table, items, run, groupId, handlers) {
  const allFinished = items.every((it) => getProgress(run, it.id).done);
  const form = unit(el("form", "flow-item"), groupId, allFinished);
  form.appendChild(mathText("p", "flow-prompt", table.prompt));

  const columns = ["expression", "writtenOut", "count", "exponent"];
  const thead = el("thead");
  const headRow = el("tr");
  for (const key of columns) headRow.appendChild(el("th", "", table.columns[key]));
  thead.appendChild(headRow);

  const inputs = [];
  const wrongRows = [];
  const tbody = el("tbody");
  table.rows.forEach((row, i) => {
    const tr = el("tr");
    const expression = el("td");
    renderMath(expression, row.expression);
    const writtenOut = el("td", "flow-written-out");
    renderMath(writtenOut, row.writtenOut);
    tr.append(expression, writtenOut);

    for (const col of ["count", "exponent"]) {
      const item = items.find((it) => it.row === i && it.col === col);
      const cell = el("td");
      cell.dataset.label = table.columns[col]; // shown above the box on a phone, where rows become cards
      // Filled in by code already, as a worked example; not something to answer
      if (!item) {
        cell.textContent = String(row.given[col]);
        cell.classList.add("is-given");
        tr.appendChild(cell);
        continue;
      }
      const progress = getProgress(run, item.id);
      if (progress.done) {
        if (progress.revealed) renderTextWithMath(cell, item.answerText);
        else cell.textContent = progress.lastAnswer;
        cell.classList.add(progress.revealed ? "is-revealed" : "is-correct");
      } else {
        const label = `${col === "count" ? "Number of factors" : "Exponent of the answer"}, row ${i + 1}`;
        const input = keyed(numberInput(label, progress.lastAnswer), `input:${item.id}`);
        const kind = progress.feedback?.kind;
        if (kind === "wrong" || kind === "invalid") {
          input.classList.add("is-wrong");
          if (!wrongRows.includes(i + 1)) wrongRows.push(i + 1);
        }
        inputs.push([item.id, input]);
        cell.appendChild(input);
      }
      tr.appendChild(cell);
    }
    tbody.appendChild(tr);
  });
  const tableEl = el("table", "flow-table flow-examples");
  tableEl.append(thead, tbody);
  // wide on a phone: scroll the table, not the page
  const scroller = el("div", "flow-table-scroll");
  scroller.appendChild(tableEl);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const filled = inputs.filter(([, input]) => input.value.trim() !== "");
    if (filled.length) handlers.onAnswers(filled.map(([id, input]) => [id, input.value]));
  });
  form.append(scroller, checkButton(groupId, inputs.length === 0));

  // One message for the whole table
  const feedback = feedbackNode(null);
  const progresses = items.map((it) => getProgress(run, it.id));
  if (progresses.every((p) => p.done)) {
    const revealed = progresses.some((p) => p.revealed);
    const { line, fresh } = lineFor(progresses[0], revealed ? LINES.revealed : LINES.correct);
    feedback.classList.add(revealed ? "is-revealed" : "is-correct");
    feedback.textContent = revealed ? `Table complete. ${line}` : line;
    if (fresh && !revealed) celebrate(feedback);
  } else if (wrongRows.length) {
    const isWrong = (it) => ["wrong", "invalid"].includes(getProgress(run, it.id).feedback?.kind) && !getProgress(run, it.id).done;
    const first = items.find((it) => it.row === wrongRows[0] - 1 && isWrong(it));
    feedback.classList.add("is-wrong");
    feedback.textContent = `${lineFor(getProgress(run, first.id).feedback, LINES.wrongTable).line} (check row ${wrongRows.join(", ")})`;
  }
  form.appendChild(feedback);

  const open = items.filter((it) => !getProgress(run, it.id).done);
  const target = open.find((it) => getProgress(run, it.id).attempts > 0) ?? open[0];
  if (target) form.appendChild(helpNode(target, getProgress(run, target.id), run, handlers));
  return withDev(form, items.map((it) => it.id), run, handlers);
}

// Read-only copy of an earlier table: what the student found ("?" where they haven't yet)
function renderReferenceTable(run, groupId) {
  const data = referenceTable(run, groupId);
  if (!data) return null;
  const wrap = el("div", "flow-reference");
  wrap.appendChild(el("p", "flow-reference-title", "Your table"));

  const tableEl = el("table", "flow-table");
  const headRow = el("tr");
  for (const v of ["x", "y"]) {
    const th = el("th");
    const symbol = el("span");
    renderMath(symbol, v);
    const name = data.table.columns[v];
    if (name && name !== v) th.append(document.createTextNode(`${name} `), bracketed(symbol));
    else th.appendChild(symbol);
    headRow.appendChild(th);
  }
  const thead = el("thead");
  thead.appendChild(headRow);
  const tbody = el("tbody");
  for (const row of data.rows) {
    const tr = el("tr");
    tr.append(el("td", "", String(row.x)), el("td", row.y === null ? "is-unknown" : "", row.y === null ? "?" : String(row.y)));
    tbody.appendChild(tr);
  }
  tableEl.append(thead, tbody);
  wrap.appendChild(tableEl);
  return wrap;
}

// ---------- the end of the worksheet ----------

function doneMessage(run, finished) {
  const skippedNames = run.steps
    .map((s, i) => (isStepSkipped(run, i) ? stepInfo(s.id)?.title ?? s.id : null))
    .filter(Boolean);
  const text = skippedNames.length
    ? `You reached the end! You skipped: ${skippedNames.join(", ")}. Click a step in the bar at the top to go back to it.`
    : finished
      ? "You finished every step! Click New scenario to try another story."
      : "You reached the end! Click New scenario to try another story.";
  return el("p", skippedNames.length ? "flow-done has-skipped" : "flow-done", text);
}

// The final card, with how much help was used (counted from the run; nothing new is logged)
function completeCard(run, message, handlers) {
  const hints = Object.values(run.progress).reduce((total, p) => total + p.hints.length, 0);
  const card = el("div", "flow-complete");
  const stats = el("ul", "flow-stats");
  stats.append(el("li", "", `Hints used: ${hints}`), el("li", "", `Skips used: ${run.skipped.length}`));
  card.append(
    el("h3", "", "Worksheet complete!"),
    message,
    stats,
    keyed(button("New scenario", "btn btn-big", handlers.onNewScenario), "complete-new")
  );
  return card;
}

// ---------- the whole step ----------

export function renderFlow(state, handlers) {
  const container = document.getElementById("flow");
  if (!container) return;
  clearMiniGraphs(); // free the old small graphs before their elements are removed
  pendingGraphs = [];
  pendingReadingGraphs = [];
  container.textContent = "";
  container.dataset.step = String(state.step);

  const run = state.flowRun;
  const step = run?.steps[state.step];
  if (!step) return;

  const info = stepInfo(step.id);
  const heading = el("h2", "", `Step ${state.step + 1} of ${run.steps.length}: ${info?.title ?? step.id}`);
  if (isStepSkipped(run, state.step)) heading.appendChild(el("span", "flow-skipped-tag", "skipped"));
  container.appendChild(heading);
  container.appendChild(mathText("p", "flow-instructions", step.instructions));

  if (step.introMath) {
    const display = el("div", "flow-intro-math");
    renderMath(display, step.introMath, true);
    container.appendChild(display);
  }
  if (step.intro) container.appendChild(mathText("p", "flow-intro", step.intro));
  if (step.referenceTable) {
    const reference = renderReferenceTable(run, step.referenceTable);
    if (reference) container.appendChild(reference);
  }

  // Draw visible items; items sharing a `group` are drawn together once, as a table
  const drawnGroups = new Set();
  const visible = visibleItems(run, state.step);
  for (const item of visible) {
    if (item.group) {
      if (drawnGroups.has(item.group)) continue;
      drawnGroups.add(item.group);
      const groupItems = visible.filter((it) => it.group === item.group);
      const table = step.tables[item.group];
      const draw = table.kind === "examples" ? renderExamplesTable : renderTable;
      container.appendChild(draw(table, groupItems, run, item.group, handlers));
      continue;
    }
    const progress = getProgress(run, item.id);
    if (item.type === "choice") container.appendChild(renderChoice(item, progress, run, handlers, step));
    if (item.type === "number") container.appendChild(renderNumber(item, progress, run, handlers, step));
    if (item.type === "pair") container.appendChild(renderPair(item, progress, run, handlers, step));
  }

  // Back / Skip for now / Next
  const complete = isStepComplete(run, state.step);
  const movable = canMoveOn(run, state.step);
  const isLast = state.step === run.steps.length - 1;
  const nav = el("div", "flow-nav");

  const back = keyed(button("Back", "btn btn-secondary", handlers.onBack), "nav:back");
  back.disabled = state.step === 0;
  nav.appendChild(back);

  const right = el("div", "flow-nav-right");
  if (!movable) right.appendChild(keyed(button("Skip for now", "btn btn-secondary", handlers.onSkip), "nav:skip"));
  if (!isLast) {
    const next = keyed(button("Next", "btn", handlers.onNext), "nav:next");
    next.disabled = !movable;
    if (!movable) next.title = "Finish this step, or skip it for now";
    right.appendChild(next);
  }
  nav.appendChild(right);
  container.appendChild(nav);

  // The end: shown on the last step, or anywhere once every step is truly finished.
  // With all six steps finished or skipped it becomes the "Worksheet complete!" card.
  const allFinished = run.steps.every((_, i) => isStepComplete(run, i));
  if (allFinished || (isLast && movable)) {
    const message = doneMessage(run, allFinished || complete);
    const allPassed = run.steps.every((_, i) => canMoveOn(run, i));
    container.appendChild(allPassed ? completeCard(run, message, handlers) : message);
  }

  // Now that the step is on the page, draw its small graphs (same axes for all of one item)
  for (const { ids, paramsList, fitList } of pendingGraphs) renderMiniGraphs(ids, state.concept, paramsList, fitList);
  for (const { id, params, highlight } of pendingReadingGraphs) renderReadingGraph(id, state.concept, params, highlight);
  pendingGraphs = [];
  pendingReadingGraphs = [];

}
