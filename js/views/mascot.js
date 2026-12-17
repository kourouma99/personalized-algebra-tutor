/*
  mascot.js — a small, original SVG character, shared by the sign-in screen
  (views/signIn.js) and the formula helper button (views/formulaHelper.js).

  GENERIC: knows nothing about sign-in or formulas. Callers get a DOM node plus a
  setMascotState() function and just switch states; this file owns the drawing and
  the CSS classes that drive the animations in css/components.css.

  States:
    idle     -> blinks and wiggles now and then (random, via CSS animation-delay)
    covering -> hands move up to cover the eyes (typing something private)
    happy    -> a little jump, eyes closed, big smile (success)
    shrug    -> one shoulder up, flat mouth, eyes narrow (something went wrong)
    wave     -> one hand raised and waving (hover: "come find out more")
    salute   -> one hand raised flat, a small nod (closing, signing off)

  setPeeking(on) toggles an extra "is-peeking" class, independent of the state
  above, for the idle mascot occasionally leaning out of a corner.

  Respects prefers-reduced-motion: the CSS disables the keyframe animations (jump,
  wiggle, peek, wave) there, but the expression itself (eyes/hands/mouth shape per
  state) always still changes, since that is the part that carries meaning.
*/

const STATES = ["idle", "covering", "happy", "shrug", "wave", "salute"];

function svgEl(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

// Builds the mascot's SVG markup once; states are pure CSS from then on
function buildSvg() {
  const svg = svgEl("svg", { class: "mascot-svg", viewBox: "0 0 100 100", "aria-hidden": "true" });
  svg.append(
    svgEl("ellipse", { class: "mascot-shadow", cx: "50", cy: "92", rx: "26", ry: "5" }),
    svgEl("circle", { class: "mascot-body", cx: "50", cy: "54", r: "36" }),
    svgEl("g", { class: "mascot-eyes" }),
    svgEl("path", { class: "mascot-mouth", d: "M36 66 Q50 76 64 66" }),
    svgEl("ellipse", { class: "mascot-cheek left", cx: "26", cy: "60", rx: "6", ry: "4" }),
    svgEl("ellipse", { class: "mascot-cheek right", cx: "74", cy: "60", rx: "6", ry: "4" }),
    svgEl("g", { class: "mascot-hands" })
  );
  const eyes = svg.querySelector(".mascot-eyes");
  eyes.append(
    svgEl("circle", { class: "mascot-eye left", cx: "36", cy: "48", r: "6" }),
    svgEl("circle", { class: "mascot-eye right", cx: "64", cy: "48", r: "6" })
  );
  const hands = svg.querySelector(".mascot-hands");
  hands.append(
    svgEl("ellipse", { class: "mascot-hand left", cx: "16", cy: "58", rx: "10", ry: "12" }),
    svgEl("ellipse", { class: "mascot-hand right", cx: "84", cy: "58", rx: "10", ry: "12" })
  );
  return svg;
}

/*
  Creates one mascot. Returns { node, setMascotState(name), setPeeking(on) }.
  `node` is a <div class="mascot"> ready to insert anywhere; give it its own
  wrapping element (button, corner widget, ...) for layout and interaction.
*/
export function createMascot(initial = "idle") {
  const node = document.createElement("div");
  node.className = "mascot";
  node.appendChild(buildSvg());

  function setMascotState(name) {
    const state = STATES.includes(name) ? name : "idle";
    for (const s of STATES) node.classList.toggle(`is-${s}`, s === state);
    node.dataset.state = state;
  }
  function setPeeking(on) {
    node.classList.toggle("is-peeking", Boolean(on));
  }
  setMascotState(initial);

  return { node, setMascotState, setPeeking };
}
