/*
  feedbackText.js — the short, encouraging lines shown after an answer.

  Wording only: nothing here checks answers. views/flowView.js decides which pool
  fits, and lineFor() picks one line at random. The pick is remembered for that
  answer, so the line stays the same when the page redraws (a hint, Back, Next).

  Lines are friendly and never mocking. No DOM, so it can be imported in Node.
*/

export const LINES = {
  correct: [
    "Correct!",
    "Nailed it!",
    "That's the one.",
    "Spot on!",
    "Yes! Nicely done.",
    "Right on the line.",
  ],
  // another form of an answer that was already correct
  again: [
    "Also correct!",
    "That works too!",
    "Same value, new outfit. Correct!",
  ],
  wrong: [
    "Not quite, try again.",
    "Not quite. Give it another go.",
    "Not this time. Your pencil has an eraser for a reason.",
    "Not yet. Every good notebook has some crossing out.",
  ],
  // a wrong answer where there is a table to look at
  wrongTable: [
    "Not quite. Take another look at the table.",
    "Not quite. The table might have something to say.",
    "Not yet. Check the rows once more.",
  ],
  // a wrong answer about a graph
  wrongGraph: [
    "Not quite. Take another look at the graph.",
    "Not yet. Follow the line once more.",
    "Not quite. Check the axes and try again.",
  ],
  // the "change per step" question in linear's Notice
  wrongSlope: [
    "Close! The slope slipped away from you.",
    "Not quite. Compare two rows that are next to each other.",
  ],
  // a different answer after a correct one: the earlier one still counts
  wrongAgain: [
    "That one isn't equal to the answer. Your earlier answer was right.",
    "That one isn't equal to it, but no worries: your earlier answer was right.",
  ],
  // after "Show answer", added behind "The answer is …"
  revealed: [
    "Let's keep going.",
    "Now you know. Onward!",
    "On to the next one.",
  ],
};

const picked = new WeakMap(); // answer's feedback object -> its line

/*
  A line from `pool` for this key (any object that stands for one answer).
  Returns { line, fresh }: fresh is true only the first time, so the view
  celebrates a new correct answer once and not on every redraw.
*/
export function lineFor(key, pool, rng = Math.random) {
  const fresh = !picked.has(key);
  if (fresh) picked.set(key, pool[Math.floor(rng() * pool.length)]);
  return { line: picked.get(key), fresh };
}
