// The demo sign-in screen in the real page (jsdom). node tests/page/signin.page.mjs [normal|dev]
// "normal": the sign-in flow, Parry's moods, sign out. "dev": ?dev=1 skips sign-in.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

import { ROOT as dir } from "../helpers.mjs";
const dev = process.argv[2] === "dev";
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(html, { url: dev ? "http://localhost:3000/?dev=1" : "http://localhost:3000/", pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.scrollIntoView = () => {};
globalThis.katex = { render: (latex, el) => { el.textContent = latex; } };
const element = () => ({ on() {}, setAttribute() {} });
window.JXG = { JSXGraph: { initBoard: () => ({ create: element }), freeBoard() {} } };
globalThis.JXG = window.JXG;
const origLog = console.log;
console.log = (...a) => { if (a[0] !== "response:") origLog(...a); };

const load = (p) => import(pathToFileURL(path.join(dir, p)).href);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await load("js/main.js");
await sleep(30);

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const hidden = (id) => document.getElementById(id).hidden;

if (dev) {
  assert.ok(hidden("signin") && !hidden("app"), "?dev=1 skips sign-in");
  assert.ok(hidden("user-bar"), "no user, no greeting");
  assert.ok($$("#concept-picker button").length >= 4, "the app is there");
  origLog("sign-in dev skip test passed");
  process.exit(0);
}

// ---------- the sign-in screen comes first ----------
const { LINES } = await load("js/views/parry.js");
assert.ok(!hidden("signin") && hidden("app"), "sign-in shown, app hidden");
assert.equal($(".demo-badge").textContent, "Demo mode");
assert.ok(document.activeElement === $("#si-email"), "cursor starts in the email box");
const mood = () => $(".parry-svg").dataset.mood;
const says = () => $(".parry-bubble").textContent;
const error = () => $("#signin-error").textContent;
assert.equal($("#signin-error").getAttribute("aria-live"), "polite", "errors are in an aria-live region");
assert.ok(LINES.load.includes(says()), `Parry greets: ${says()}`);
assert.equal(mood(), "idle");
assert.equal(document.querySelector('label[for="si-email"]').textContent, "What's your email?", "real label");
assert.ok($("#si-name").closest(".signin-field").hidden && $("#si-password").closest(".signin-field").hidden, "step 1 shows only the email");

const type = (id, value) => {
  const input = document.getElementById(id);
  input.focus();
  input.value = value;
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
};
const submit = async () => { $(".signin-form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })); await sleep(20); };
const pupilX = () => parseFloat($(".parry-svg").style.getPropertyValue("--look-x"));

// Parry's eyes follow the email field
type("si-email", "a");
const early = pupilX();
type("si-email", "someone.with.a.long.name");
assert.ok(mood() === "typing" && pupilX() > early && early < 0, `eyes slide along as you type (${early} -> ${pupilX()})`);

// an invalid email: a shrug, a joke, and a clear message about what to fix
await submit();
assert.equal(mood(), "shrug");
assert.match(error(), /name@school\.edu/, "says what to fix");
assert.ok(LINES.invalidEmail.includes(says()), says());
assert.equal($("#si-email").getAttribute("aria-invalid"), "true");
assert.ok(document.activeElement === $("#si-email"), "focus goes back to the email");
assert.equal(mood(), "shrug", "the shrug stays");

// a known email goes to the password step, in the same form
type("si-email", "demo@udmercy.edu");
assert.equal(mood(), "typing", "typing again ends the shrug");
await submit();
assert.equal($$("#signin form").length, 1, "one form");
assert.equal($(".signin-prompt").textContent, "Welcome back! Password?");
assert.equal($(".signin-form button[type=submit]").textContent, "Sign in");
assert.ok(LINES.known.includes(says()));
assert.equal($("#si-email").closest(".signin-field").hidden, true);
assert.equal($(".signin-who strong").textContent, "demo@udmercy.edu");
assert.ok(document.activeElement === $("#si-password"), "password box focused");
await sleep(5);
assert.equal(mood(), "hiding", "hands over the eyes while the password has focus");
assert.ok(LINES.known.includes(says()), "the welcome stays until the student does something");
$("#si-email").focus(); // (hidden, but focus can move away and back)
$("#si-password").focus();
await sleep(5);
assert.ok(LINES.password.includes(says()), `"not looking" line: ${says()}`);
assert.equal($("#si-password").type, "password");
$("#si-show").focus();
$("#si-show").checked = true;
$("#si-show").dispatchEvent(new window.Event("change", { bubbles: true }));
assert.equal($("#si-password").type, "text");
assert.equal(mood(), "peeking", "peeks when the password is shown");
$("#si-show").checked = false;
$("#si-show").dispatchEvent(new window.Event("change", { bubbles: true }));
assert.equal(mood(), "hiding");

// a wrong password
type("si-password", "nope");
await submit();
assert.equal(mood(), "shrug");
assert.match(error(), /password doesn't match this email/);
assert.ok(LINES.wrongPassword.includes(says()));
assert.equal($("#si-password").getAttribute("aria-invalid"), "true");

// "Not you?" goes back to step 1
$(".signin-who button").click();
assert.ok(!$("#si-email").closest(".signin-field").hidden && $("#si-password").closest(".signin-field").hidden);
assert.equal($(".signin-form button[type=submit]").textContent, "Continue");
assert.equal($("#si-password").value, "", "nothing left in the password box");
assert.equal(error(), "");

// a new email: name + password + confirm
type("si-email", "Kim@School.edu");
await submit();
assert.equal($(".signin-prompt").textContent, "New here? Let's make your account.");
assert.equal($(".signin-form button[type=submit]").textContent, "Create account");
assert.ok(LINES.fresh.includes(says()));
assert.ok(!$("#si-name").closest(".signin-field").hidden && !$("#si-confirm").closest(".signin-field").hidden, "name and confirm shown");
await submit();
assert.match(error(), /Enter your name/);
type("si-name", "Kim Lee");
type("si-password", "secret1");
type("si-confirm", "secret2");
await submit();
assert.equal(mood(), "shrug");
assert.match(error(), /passwords don't match/);
assert.ok(LINES.mismatch.includes(says()));
assert.equal($("#si-confirm").getAttribute("aria-invalid"), "true");
type("si-confirm", "secret1");
await submit();
assert.equal(mood(), "happy", "happy jump on success");
assert.ok($(".parry.is-jumping") && $(".parry .confetti i"), "jump and confetti");
assert.ok(LINES.signedUp.includes(says()));
assert.equal($(".signin-form button[type=submit]").disabled, true, "no double submit");
assert.ok(!hidden("signin") && hidden("app"), "the app appears after the jump, not before");
await sleep(1300);

// ---------- the app, signed in ----------
assert.ok(hidden("signin") && !hidden("app"), "app shown after sign-in");
assert.ok(!hidden("user-bar") && $(".user-greeting").textContent === "Hi, Kim Lee", "greeting in the header");
assert.equal($("#user-bar button").textContent, "Sign out");
assert.ok($$("#concept-picker button").length >= 4 && $("#scenario h2"), "the normal app is drawn");
const stored = JSON.stringify([...Array(window.sessionStorage.length).keys()].map((i) => window.sessionStorage.getItem(window.sessionStorage.key(i))));
assert.ok(!stored.includes("secret1") && !stored.includes("secret2"), "no password stored");
assert.ok(stored.includes("kim@school.edu") && stored.includes("Kim Lee"), "email and name remembered");

// sign out: back to the sign-in screen, with a fresh form
$("#user-bar button").click();
await sleep(20);
assert.ok(!hidden("signin") && hidden("app") && hidden("user-bar"), "signed out");
assert.equal($("#si-email").value, "", "fresh form");
assert.equal(mood(), "idle");

// the account made in this tab is known now; any non-empty password signs in
type("si-email", "kim@school.edu");
await submit();
assert.equal($(".signin-prompt").textContent, "Welcome back! Password?");
type("si-password", "whatever");
await submit();
assert.equal(mood(), "happy");
assert.ok(LINES.signedIn.includes(says()));
await sleep(1300);
assert.ok(!hidden("app") && $(".user-greeting").textContent === "Hi, Kim Lee");
origLog("sign-in page test passed");
process.exit(0);
