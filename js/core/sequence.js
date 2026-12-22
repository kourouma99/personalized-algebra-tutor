/*
  sequence.js — the learning steps a student goes through for any concept:
    Explore → Notice → Represent → Solve → Explain → Transfer

  The steps are GENERIC, so they work for algebra, physics, or anything else.
  For the first milestone this is only a PLACEHOLDER: show the step names and
  highlight the current one. Real step behavior comes later.

  Reads state.step (from state.js). Rendered by main.js into #step-sequence in index.html.
*/

// The six learning steps, in order. Generic: they work for any concept.
// A flow may use only some of these (see buildSteps in each flow): the step bar then
// shows just the ids that flow returns, in this same order (core/flowEngine.js).
export const steps = [
  { id: "explore", title: "Explore", description: "Read the story and get curious." },
  { id: "notice", title: "Notice", description: "Spot patterns in the numbers." },
  { id: "represent", title: "Represent", description: "Connect the story, table, graph, and formula." },
  { id: "solve", title: "Solve", description: "Use the model to answer the question." },
  { id: "explain", title: "Explain", description: "Say what the slope and intercept mean." },
  { id: "transfer", title: "Transfer", description: "Apply the idea to a new situation." },
];

const STEP_BY_ID = Object.fromEntries(steps.map((s) => [s.id, s]));

// Look up a step's title/description by id (used because a flow's own step list may be
// shorter than the six above, e.g. Exponent Rules merges Represent into Notice).
export function stepInfo(id) {
  return STEP_BY_ID[id] ?? null;
}

/*
  nav (optional, given by main.js when a guided flow is running):
    steps       -> the ids of the current flow's own steps, in order (its run.steps)
    status(i)   -> "done" | "skipped" | null, shown as a marker on the step
    canVisit(i) -> true if the student may jump to step i
    onSelect(i) -> called when the student clicks step i
  Without nav, the bar is just a display of all six steps, as before.
*/
export function renderSequence(state, nav) {
  const container = document.getElementById("step-sequence");
  if (!container) return;
  container.textContent = "";

  const list = document.createElement("ol");
  list.className = "step-list";

  const ids = nav?.steps ?? steps.map((s) => s.id);
  ids.forEach((id, i) => {
    const step = stepInfo(id) ?? { title: id, description: "" };
    const item = document.createElement("li");
    const status = nav?.status(i) ?? null;
    const clickable = Boolean(nav?.canVisit(i)) && i !== state.step;

    // A button when the student can jump there, plain text otherwise
    const label = document.createElement(clickable ? "button" : "span");
    label.textContent = step.title;
    if (clickable) {
      label.type = "button";
      label.className = "step-link";
      label.dataset.focusKey = `step:${i}`; // see views/focus.js
      label.addEventListener("click", () => nav.onSelect(i));
    }
    item.appendChild(label);
    item.title = step.description; // shows on hover

    if (status) {
      item.classList.add(`is-${status}`);
      const marker = document.createElement("span");
      marker.className = "step-marker";
      marker.textContent = status === "done" ? " ✓" : " (skipped)";
      if (status === "done") marker.setAttribute("aria-label", "done");
      item.appendChild(marker);
    }
    if (i === state.step) {
      item.classList.add("is-current");
      item.setAttribute("aria-current", "step"); // screen readers: "current step"
    }
    list.appendChild(item);
  });

  container.appendChild(list);
}

// Ready for later: move between steps without going out of range
export function nextStep(step) {
  return Math.min(step + 1, steps.length - 1);
}

export function previousStep(step) {
  return Math.max(step - 1, 0);
}