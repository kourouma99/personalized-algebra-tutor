/*
  signIn.js — the email-first sign-in screen (a DEMO; see auth/authClient.js).

  One form, three steps (never two pages):
    1. "What's your email?"            -> Continue
    2. known email: "Welcome back! Password?"           -> Sign in
       new email:   "New here? Let's make your account." -> name + password + confirm -> Create account
  "Not you? Use a different email" goes back to step 1.

  This view asks auth/authClient.js for every decision (is the email known? is the password
  right?) and tells Parry (views/parry.js) how to react. It never stores or checks passwords.
  Errors go in an aria-live region and always say what to fix; Parry's joke goes in his bubble.

  Draws into #signin in index.html. onSignedIn(user) is called after the happy jump.
*/

import { checkEmail, signIn, signUp, DEMO_ACCOUNT } from "../auth/authClient.js";
import { createParry, LINES } from "./parry.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// A labelled text box: <div class="signin-field"><label for=id>…</label><input id=id></div>
function field(id, label, { type = "text", autocomplete = "off", inputMode } = {}) {
  const wrap = el("div", "signin-field");
  const labelEl = el("label", "", label);
  labelEl.htmlFor = id;
  const input = el("input", "signin-input");
  input.id = id;
  input.type = type;
  input.autocomplete = autocomplete;
  if (inputMode) input.inputMode = inputMode;
  wrap.append(labelEl, input);
  return { wrap, label: labelEl, input };
}

export function renderSignIn({ onSignedIn, celebrationMs = 1100 }) {
  const root = document.getElementById("signin");
  if (!root) return null;
  root.textContent = "";

  const card = el("div", "card signin-card");
  card.appendChild(el("span", "demo-badge", "Demo mode"));
  card.appendChild(el("h2", "signin-title", "Sign in"));

  const stage = el("div", "parry-stage");
  const parry = createParry(stage);
  card.appendChild(stage);

  const form = el("form", "signin-form");
  form.noValidate = true;
  const prompt = el("p", "signin-prompt");
  prompt.id = "signin-prompt";

  const who = el("p", "signin-who");
  const whoEmail = el("strong");
  const change = el("button", "btn-link", "Not you? Use a different email");
  change.type = "button";
  who.append(whoEmail, document.createTextNode(" "), change);

  const email = field("si-email", "What's your email?", { type: "email", autocomplete: "username", inputMode: "email" });
  const name = field("si-name", "Your name", { autocomplete: "name" });
  const password = field("si-password", "Password", { type: "password", autocomplete: "current-password" });
  const confirm = field("si-confirm", "Confirm password", { type: "password", autocomplete: "new-password" });

  const showWrap = el("label", "signin-show");
  const show = el("input");
  show.type = "checkbox";
  show.id = "si-show";
  showWrap.append(show, document.createTextNode(" Show password"));

  const error = el("p", "signin-error");
  error.id = "signin-error";
  error.setAttribute("aria-live", "polite");
  error.setAttribute("aria-atomic", "true");

  const submit = el("button", "btn", "Continue");
  submit.type = "submit";

  const demoHint = el("p", "signin-hint", `Demo only. Try ${DEMO_ACCOUNT.email} with password demo123, or use any other email to make a demo account.`);

  form.append(prompt, who, email.wrap, name.wrap, password.wrap, confirm.wrap, showWrap, error, submit);
  card.append(form, demoHint);
  root.appendChild(card);

  // ---------- state ----------
  let step = "email"; // "email" | "password" | "create"
  let busy = false;
  let knownEmail = "";
  let spoke = false; // Parry has commented on the typing
  let held = false; // the shrug stays until the student changes something

  function clearError() {
    error.textContent = "";
    for (const f of [email, name, password, confirm]) {
      f.input.removeAttribute("aria-invalid");
      f.input.removeAttribute("aria-describedby");
    }
  }

  // text = what to fix (read by screen readers); pool = Parry's line; input = the box to blame
  function fail(text, pool, input) {
    error.textContent = text;
    parry.setMood("shrug");
    parry.sayFrom(pool);
    held = true;
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", error.id);
      input.focus();
    }
  }

  function setStep(next) {
    step = next;
    held = false;
    spoke = false;
    clearError();
    const onEmail = step === "email";
    email.wrap.hidden = !onEmail;
    who.hidden = onEmail;
    name.wrap.hidden = step !== "create";
    password.wrap.hidden = onEmail;
    confirm.wrap.hidden = step !== "create";
    showWrap.hidden = onEmail;
    show.checked = false;
    applyShow();
    for (const f of [password, confirm]) f.input.value = "";
    whoEmail.textContent = knownEmail;

    if (onEmail) {
      prompt.textContent = "";
      submit.textContent = "Continue";
    } else if (step === "password") {
      prompt.textContent = "Welcome back! Password?";
      password.label.textContent = "Password";
      password.input.autocomplete = "current-password";
      submit.textContent = "Sign in";
    } else {
      prompt.textContent = "New here? Let's make your account.";
      password.label.textContent = "Choose a password";
      password.input.autocomplete = "new-password";
      submit.textContent = "Create account";
    }
    prompt.hidden = onEmail;
    updateMood();
  }

  function applyShow() {
    const type = show.checked ? "text" : "password";
    password.input.type = type;
    confirm.input.type = type;
  }

  // Hands over the eyes while a password box (or its "show" checkbox) has focus
  function inPasswordGroup(node) {
    return [password.input, confirm.input, show].includes(node);
  }
  function updateMood() {
    if (held || parry.mood() === "happy") return; // a shrug or the celebration is not interrupted
    const active = document.activeElement;
    if (inPasswordGroup(active)) parry.setMood(show.checked ? "peeking" : "hiding");
    else if (active === email.input && email.input.value) parry.setMood("typing");
    else parry.setMood("idle");
    if (active !== email.input) parry.lookAt(null);
  }

  // ---------- Parry follows the fields ----------
  email.input.addEventListener("input", () => {
    if (!spoke) parry.sayFrom(LINES.typing); // once per try, so the bubble doesn't flicker
    spoke = true;
    parry.setMood("typing");
    parry.lookAt(Math.min(email.input.value.length, 28) / 28);
  });
  email.input.addEventListener("focus", () => {
    if (held) return;
    parry.setMood(email.input.value ? "typing" : "idle");
    parry.lookAt(Math.min(email.input.value.length, 28) / 28);
  });
  form.addEventListener("focusin", (event) => {
    if (inPasswordGroup(event.target) && !held) {
      if (!show.checked) parry.sayFrom(LINES.password);
      updateMood();
    }
  });
  form.addEventListener("input", () => { held = false; });
  form.addEventListener("focusout", () => {
    // wait for the new focus to land, then see where it went
    setTimeout(updateMood, 0);
  });
  show.addEventListener("change", () => {
    held = false;
    applyShow();
    if (show.checked) parry.sayFrom(LINES.peek);
    else parry.sayFrom(LINES.password);
    updateMood();
  });

  change.addEventListener("click", () => {
    knownEmail = "";
    setStep("email");
    email.input.select();
    email.input.focus();
    parry.sayFrom(LINES.typing);
  });

  function done(user, pool) {
    busy = true;
    submit.disabled = true;
    error.textContent = "";
    parry.celebrate();
    parry.sayFrom(pool);
    error.textContent = `Signed in as ${user.name}.`; // read out by screen readers
    setTimeout(() => onSignedIn(user), celebrationMs);
  }

  // ---------- submitting ----------
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    clearError();

    if (step === "email") {
      const result = await checkEmail(email.input.value);
      if (!result.valid) {
        fail("Enter an email like name@school.edu.", LINES.invalidEmail, email.input);
        return;
      }
      knownEmail = email.input.value.trim();
      setStep(result.exists ? "password" : "create");
      (result.exists ? password : name).input.focus();
      parry.sayFrom(result.exists ? LINES.known : LINES.fresh); // after the focus, which has its own line
      return;
    }

    if (step === "password") {
      if (!password.input.value) {
        fail("Enter your password.", LINES.missing, password.input);
        return;
      }
      const result = await signIn(knownEmail, password.input.value);
      if (!result.ok) {
        fail("That password doesn't match this email. Check it and try again, or use a different email.", LINES.wrongPassword, password.input);
        return;
      }
      done(result.user, LINES.signedIn);
      return;
    }

    // create
    if (!name.input.value.trim()) return fail("Enter your name.", LINES.missing, name.input);
    if (!password.input.value) return fail("Enter a password.", LINES.missing, password.input);
    if (password.input.value !== confirm.input.value) {
      return fail("The two passwords don't match. Type the same password in both boxes.", LINES.mismatch, confirm.input);
    }
    const result = await signUp({ email: knownEmail, name: name.input.value, password: password.input.value });
    if (!result.ok) {
      fail("That email already has an account. Use a different email, or sign in.", LINES.missing, null);
      return;
    }
    done(result.user, LINES.signedUp);
  });

  setStep("email");
  parry.sayFrom(LINES.load);
  return { parry, email: email.input };
}
