/*
  helpers.mjs — shared by every test file.

  ROOT: the project folder (tests/ is one level below it).
  RUNS: how many random scenarios the logic tests try. Default 400, so `npm test`
        stays fast. Set TEST_RUNS for a deeper check, e.g. TEST_RUNS=3000 npm test.
*/
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
export const RUNS = Number(process.env.TEST_RUNS) || 400;

// Import a project file by its path from the project root, e.g. load("js/main.js")
export const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

/*
  Signs in through the real sign-in screen (js/views/signIn.js) with a demo class
  code, so page tests can reach the app underneath. Call after loading js/main.js
  and letting the DOM settle. Needs globalThis.window/document already set up, as
  every page test does before loading js/main.js.
*/
export async function signInForTests() {
  const form = document.querySelector(".signin-form");
  if (!form) return; // already signed in
  form.querySelector('[aria-label="Class code"]').value = "DEMO";
  form.querySelector('[aria-label="Student code"]').value = "TEST-1234";
  form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 500)); // mascot's happy pause before the app starts
}
