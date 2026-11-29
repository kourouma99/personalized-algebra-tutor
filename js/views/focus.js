/*
  focus.js — keeps keyboard focus in place when the page redraws.

  The views rebuild their buttons and boxes after every action, which would drop
  focus back to the top of the page. main.js calls rememberFocus() before a redraw
  and restoreFocus() after it. Focus lands on the same control, or on the next
  sensible one if that control is gone, disabled, or its question is finished.

  Views mark their elements with:
    data-focus-key   on every control that gets rebuilt (same key = same control)
    data-unit        on each question (or table) in the worksheet
    data-done        on a finished question, and on its boxes
*/

const flow = () => document.getElementById("flow");

const usable = (node) => Boolean(node) && !node.disabled && !node.closest("[hidden]");

const byKey = (key) => [...document.querySelectorAll("[data-focus-key]")].find((n) => n.dataset.focusKey === key);

const units = () => [...(flow()?.querySelectorAll("[data-unit]") ?? [])];

// Boxes and choices that still need an answer, in page order
function openControls(root) {
  return [...root.querySelectorAll("input:not([data-done]), .flow-choice")].filter(usable);
}

// The first thing left to do: an open question (those from `from` onwards first),
// else Next, else the final card's button, else the step's heading
function nextControl(from = 0) {
  if (!flow() || flow().hidden) return null;
  const all = units();
  const open = [...all.slice(from), ...all.slice(0, from)].flatMap(openControls);
  return open[0]
    ?? [byKey("nav:next"), byKey("complete-new")].find(usable)
    ?? flow().querySelector("h2");
}

// Call BEFORE redrawing. Returns null if no rebuilt control has focus.
export function rememberFocus() {
  const active = document.activeElement;
  const key = active?.dataset?.focusKey;
  if (!key) return null;
  const unit = active.closest("[data-unit]");
  return {
    key,
    step: flow()?.dataset.step,
    unit: unit?.dataset.unit,
    wasDone: unit?.hasAttribute("data-done"),
    // position among the question's choices, to move on from a wrong one
    choice: unit ? [...unit.querySelectorAll(".flow-choice")].indexOf(active) : -1,
  };
}

// Where focus should go after the redraw: { target, scroll }. scroll: bring it into
// view if it is off screen (e.g. a new hint pushed its button down).
function choose(memory) {
  const same = byKey(memory.key);
  const move = (target) => ({ target, scroll: true });

  // moved to another step: Back and Next stay put if they work there. main.js
  // handles the scrolling, so don't scroll here.
  if (memory.step !== flow()?.dataset.step && /^(nav|step|choice|input|check|help|dev):/.test(memory.key)) {
    const keep = ["nav:back", "nav:next"].includes(memory.key) && usable(same);
    return { target: keep ? same : nextControl(), scroll: false };
  }

  const index = units().findIndex((u) => u.dataset.unit === memory.unit);
  const unit = units()[index];
  // the question was just finished: on to the next one
  if (unit && !memory.wasDone && unit.hasAttribute("data-done")) return move(nextControl(index + 1));
  if (usable(same)) return move(same);
  // a wrong choice is now disabled: the next choice of the same question
  if (unit && memory.choice >= 0) {
    const choices = [...unit.querySelectorAll(".flow-choice")];
    const after = [...choices.slice(memory.choice + 1), ...choices.slice(0, memory.choice)].find(usable);
    if (after) return move(after);
  }
  return move(nextControl(Math.max(index, 0)));
}

// Call AFTER redrawing, with what rememberFocus() returned
export function restoreFocus(memory) {
  if (!memory) {
    // nothing to restore: put the cursor in the first empty box, unless the
    // student is on some other control
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected && !flow()?.contains(active)) return;
    flow()?.querySelector("input:not([disabled]):not([data-done])")?.focus({ preventScroll: true });
    return;
  }
  const { target, scroll } = choose(memory);
  if (!target) return;
  if (target.tagName === "H2") target.tabIndex = -1;
  target.focus({ preventScroll: !scroll });
}
