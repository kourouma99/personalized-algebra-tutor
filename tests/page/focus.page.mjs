// Keyboard focus after redraws, in the real page (jsdom, KaTeX/JSXGraph stubbed). Run with `npm test`.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { ROOT, load } from "../helpers.mjs";

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: "http://localhost:3000/", pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.scrollIntoView = () => {};
globalThis.katex = { render: (latex, el) => { el.textContent = latex; } };
window.JXG = { JSXGraph: { initBoard: () => ({ create: () => ({ on() {}, setAttribute() {} }) }), freeBoard() {} } };
globalThis.JXG = window.JXG;
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };

const { default: linearFlow } = await load("js/flows/linearFlow.js");
linearFlow.settings.representFormat = "choose";
// the app sits behind the demo sign-in: start these tests signed in
window.sessionStorage.setItem("tutor.demo.session", JSON.stringify({ email: "demo@udmercy.edu", name: "Demo Student" }));
await load("js/main.js");
await new Promise((r) => setTimeout(r, 10));
const { state } = await load("js/state.js");

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const focused = () => document.activeElement.dataset.focusKey;
const key = (k) => $$("[data-focus-key]").find((n) => n.dataset.focusKey === k);
// what a keyboard user does: the control has focus, then it is activated
const press = (node) => { node.focus(); node.click(); };
const item = (id) => state.flowRun.steps[state.step].items.find((i) => i.id === id);
const choice = (id, right) => key(`choice:${id}:${item(id).options.find((o) => item(id).check(o.key) === right).key}`);
const y = (x) => state.concept.evaluate(state.params, x);
const enter = (input, value) => {
  input.focus();
  input.value = String(value);
  input.form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
};

// pickers keep focus on the button that was used
for (const k of ["concept:exponential", "concept:linear-equation", "interest:music"]) {
  press(key(k));
  assert.equal(focused(), k);
}
key("interest-input").value = "cooking";
press(key("interest-go"));
assert.equal(focused(), "interest-go", "Go keeps focus");
press(key("interest:sports"));

// a wrong choice moves to another open choice; hints keep focus on the help button
const wrong = choice("explore-predict", false);
const wrongKey = wrong.dataset.focusKey;
press(wrong);
assert.ok(focused().startsWith("choice:explore-predict:") && focused() !== wrongKey, focused());
press(key("help:explore-predict"));
assert.equal(focused(), "help:explore-predict", "second hint");
press(key("help:explore-predict"));
assert.equal(focused(), "help:explore-predict", "Show answer");
// the right choice finishes the step: Next
press(choice("explore-predict", true));
assert.equal(focused(), "nav:next");
// Next goes to the first thing to do on the new step; Back stays on Back
press(key("nav:next"));
assert.equal(focused(), "input:notice-y-at-0");

// a wrong table cell keeps focus; Check keeps focus while the table is unfinished
enter(key("input:notice-y-at-0"), y(0) + 1);
assert.equal(focused(), "input:notice-y-at-0", "wrong cell");
key("input:notice-y-at-0").value = String(y(0));
press(key("check:notice-table"));
assert.equal(focused(), "check:notice-table");
// a finished cell hands focus to the next open one, a finished table to the next question
enter(key("input:notice-y-at-5"), y(5));
assert.equal(focused(), "input:notice-y-at-8");
enter(key("input:notice-y-at-8"), y(8));
assert.equal(focused(), "input:notice-slope");
enter(key("input:notice-slope"), state.params.m + 1);
assert.equal(focused(), "input:notice-slope", "wrong number");
enter(key("input:notice-slope"), state.params.m);
assert.equal(focused(), "nav:next", "step done");

press(key("nav:next"));
assert.ok(focused().startsWith("choice:represent-choose:"), focused());
press(key("nav:back"));
assert.equal(state.step, 1);
assert.equal(focused(), "nav:back", "Back stays on Back");
press(key("nav:back"));
assert.equal(state.step, 0);
assert.equal(focused(), "nav:next", "Back is disabled on step 1");

// step bar: the chosen step stops being a button, so focus goes into the step
press(key("step:2"));
assert.ok(focused().startsWith("choice:represent-choose:"), focused());

// skipping through: focus is never lost, and ends on something in the worksheet
while (state.step < 5) {
  press(key("nav:skip"));
  assert.ok($("#flow").contains(document.activeElement), `after skipping to step ${state.step}`);
  assert.notEqual(focused(), "nav:skip", "Enter again must not skip again");
}
press(key("nav:skip"));
assert.ok($("#flow").contains(document.activeElement));
press(key("complete-new"));
assert.equal(state.step, 0);
assert.ok(focused().startsWith("choice:explore-predict:"), `after the final card: ${focused()}`);

origLog("focus page test passed");
