/*
  parry.js — Parry the parabola, the friendly mascot of the sign-in screen.

  An ORIGINAL character drawn as inline SVG (no images, no libraries) and animated with CSS
  (see "Parry" in css/components.css). This file only draws him, sets his mood and says things.

  Moods (the SVG's data-mood; CSS does the rest):
    idle     smiling, eyes forward
    typing   smiling, eyes follow the email field
    hiding   hands over the eyes (password field focused)
    peeking  hands slightly open (the password is shown)
    happy    big smile, closed happy eyes, a jump and confetti
    shrug    unsure: wobbly mouth, hands out
  With prefers-reduced-motion nothing moves; the moods only swap faces (CSS).

  Parry's lines come from small random pools (LINES): kind and a little funny, never mocking.
  Errors also have a plain "what to fix" message, which the sign-in form shows separately.
*/

const SVG_NS = "http://www.w3.org/2000/svg";

export const LINES = {
  load: [
    "Hi! I'm Parry. I'm a parabola, so I have my ups and downs.",
    "Hello! I'm Parry. I'm a parabola: curvy, but always straight with you.",
    "Hi, I'm Parry! I'm a parabola, which means I'm very well rounded.",
  ],
  typing: [
    "I'm all eyes. Literally.",
    "Take your time. I'll just watch the letters go by.",
    "Looking good so far!",
  ],
  known: [
    "Welcome back! I'm so happy to see you again.",
    "You again! My favorite point on the graph.",
  ],
  fresh: [
    "New here? Let's make your account.",
    "A new friend! Let's get you set up.",
  ],
  password: [
    "I'm not looking. Promise.",
    "Eyes covered. Your password is safe with me.",
    "My hands are over my eyes. I see nothing!",
  ],
  peek: [
    "Okay, I peeked a little. You did show me.",
    "I can see it now. I won't tell anyone.",
  ],
  wrongPassword: [
    "Hmm, that's not it. Even I can't solve for that one.",
    "Not quite. Even a parabola gets the wrong password sometimes.",
  ],
  invalidEmail: [
    "That email looks a bit... irrational.",
    "Hmm, that doesn't look like an email to me.",
  ],
  mismatch: [
    "These two passwords aren't equal yet. Let's make them match.",
    "So close! The two passwords need to be the same.",
  ],
  missing: [
    "Oops, something is missing. Let's fill it in.",
    "Almost there! One box still needs an answer.",
  ],
  signedIn: [
    "You're in! Let's find your slope to success.",
    "Welcome back! Your graph is looking up.",
  ],
  signedUp: [
    "Account made! Let's find your slope to success.",
    "You're in! Welcome to the family of curves.",
  ],
};

let lastPick = new WeakMap();
// A random line from a pool, never the same twice in a row from that pool
export function pickLine(pool, rng = Math.random) {
  let line = pool[Math.floor(rng() * pool.length)];
  if (pool.length > 1 && line === lastPick.get(pool)) {
    line = pool[(pool.indexOf(line) + 1) % pool.length];
  }
  lastPick.set(pool, line);
  return line;
}

function svg(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
}

function drawParry() {
  const eye = (cx) =>
    svg("g", { class: "parry-eye", transform: `translate(${cx} 52)` }, [
      svg("g", { class: "eye-open" }, [
        svg("circle", { r: 14, class: "parry-eye-white" }),
        svg("circle", { r: 6, class: "parry-pupil" }),
      ]),
      svg("path", { class: "eye-happy", d: "M -10 4 Q 0 -10 10 4", fill: "none" }),
    ]);

  const root = svg(
    "svg",
    { viewBox: "0 0 160 160", class: "parry-svg", role: "img", "aria-label": "Parry, a friendly little parabola", "data-mood": "idle" },
    [
      svg("g", { class: "parry-body" }, [
        // the parabola: a rounded bowl
        svg("path", {
          class: "parry-shape",
          d: "M24 14 Q24 6 32 6 L128 6 Q136 6 136 14 C136 118 108 146 80 146 C52 146 24 118 24 14 Z",
        }),
        eye(60),
        eye(100),
        svg("circle", { cx: 44, cy: 84, r: 7, class: "parry-cheek" }),
        svg("circle", { cx: 116, cy: 84, r: 7, class: "parry-cheek" }),
        svg("path", { class: "mouth mouth-smile", d: "M64 86 Q80 102 96 86", fill: "none" }),
        svg("path", { class: "mouth mouth-happy", d: "M62 84 Q80 112 98 84 Z" }),
        svg("path", { class: "mouth mouth-shrug", d: "M64 96 Q72 88 80 96 T96 96", fill: "none" }),
      ]),
      // two tiny hands; CSS moves them up over the eyes
      svg("circle", { class: "parry-hand hand-left", cx: 26, cy: 104, r: 10 }),
      svg("circle", { class: "parry-hand hand-right", cx: 134, cy: 104, r: 10 }),
    ]
  );
  return root;
}

// Builds Parry and his speech bubble inside `container`
export function createParry(container) {
  const figure = document.createElement("div");
  figure.className = "parry";
  const art = drawParry();
  figure.appendChild(art);

  const bubble = document.createElement("p");
  bubble.className = "parry-bubble";

  container.append(figure, bubble);
  let jumpTimer = null;

  return {
    element: figure,
    mood: () => art.getAttribute("data-mood"),
    setMood(mood) {
      art.setAttribute("data-mood", mood);
    },
    // fraction 0..1 along the email box: the pupils slide left to right (null = look ahead)
    lookAt(fraction) {
      const f = fraction === null ? 0.5 : Math.min(1, Math.max(0, fraction));
      art.style.setProperty("--look-x", `${((f - 0.5) * 2 * 5).toFixed(2)}px`);
      art.style.setProperty("--look-y", fraction === null ? "0px" : "3px");
    },
    say(text) {
      bubble.textContent = text;
    },
    sayFrom(pool) {
      bubble.textContent = pickLine(pool);
    },
    // the happy jump and a short burst of confetti
    celebrate() {
      this.setMood("happy");
      figure.classList.remove("is-jumping");
      void figure.offsetWidth; // restart the animation
      figure.classList.add("is-jumping");
      const burst = document.createElement("span");
      burst.className = "confetti";
      burst.setAttribute("aria-hidden", "true");
      const pieces = 16;
      for (let i = 0; i < pieces; i++) {
        const piece = document.createElement("i");
        const angle = (2 * Math.PI * i) / pieces;
        const distance = 50 + Math.random() * 50;
        piece.style.setProperty("--dx", `${Math.round(Math.cos(angle) * distance)}px`);
        piece.style.setProperty("--dy", `${Math.round(Math.sin(angle) * distance - 20)}px`);
        piece.style.setProperty("--turn", `${Math.round(Math.random() * 360)}deg`);
        burst.appendChild(piece);
      }
      figure.appendChild(burst);
      clearTimeout(jumpTimer);
      jumpTimer = setTimeout(() => burst.remove(), 1000);
    },
  };
}
