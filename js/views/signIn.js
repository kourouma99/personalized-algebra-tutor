/*
  signIn.js — the gate in front of the app: a class code and a student code, no
  email, no name, no password. Uses authClient.js to check the codes (demo codes
  only, see that file) and views/mascot.js for the character.

  GENERIC about WHO checks the codes: this file calls authClient.signIn() and
  reacts to { ok, reason }. Swapping authClient.js for a real backend later needs
  no change here.

  Draws into #sign-in-screen in index.html. Calls onSuccess(session) once signed in;
  main.js hides this screen and starts the app.
*/

import { signIn } from "../authClient.js";
import { createMascot } from "./mascot.js";

export function renderSignIn(onSuccess) {
  const container = document.getElementById("sign-in-screen");
  if (!container) return;
  container.textContent = "";

  const card = document.createElement("div");
  card.className = "signin-card";

  const mascotWrap = document.createElement("div");
  mascotWrap.className = "signin-mascot";
  const { node: mascotNode, setMascotState } = createMascot("idle");
  mascotWrap.appendChild(mascotNode);

  const heading = document.createElement("h2");
  heading.textContent = "Sign in with your codes";
  const sub = document.createElement("p");
  sub.className = "signin-sub";
  sub.textContent = "No email, no name, no password — just the two codes your class uses.";

  const form = document.createElement("form");
  form.className = "signin-form";
  form.noValidate = true;

  const classField = document.createElement("label");
  classField.className = "signin-field";
  classField.textContent = "Class code";
  const classInput = document.createElement("input");
  classInput.type = "text";
  classInput.autocomplete = "off";
  classInput.placeholder = "e.g. DEMO";
  classInput.dataset.focusKey = "signin-class";
  classInput.setAttribute("aria-label", "Class code");
  classField.appendChild(classInput);

  const studentField = document.createElement("label");
  studentField.className = "signin-field";
  studentField.textContent = "Student code";
  const studentInput = document.createElement("input");
  studentInput.type = "text";
  studentInput.autocomplete = "off";
  studentInput.placeholder = "e.g. MATH-4821";
  studentInput.dataset.focusKey = "signin-student";
  studentInput.setAttribute("aria-label", "Student code");
  studentField.appendChild(studentInput);

  // The mascot covers its eyes while the student types their code — a little
  // privacy joke, since there's nothing sensitive here, but it plays along.
  studentInput.addEventListener("focus", () => setMascotState("covering"));
  studentInput.addEventListener("blur", () => setMascotState("idle"));

  const error = document.createElement("p");
  error.className = "signin-error";
  error.setAttribute("role", "status");

  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "btn btn-big";
  submit.textContent = "Start having fun";
  submit.dataset.focusKey = "signin-submit";

  form.append(classField, studentField, error, submit);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = signIn(classInput.value, studentInput.value);
    if (result.ok) {
      setMascotState("happy");
      error.textContent = "";
      error.classList.remove("is-error");
      // A short beat so the happy animation is seen before the screen disappears
      window.setTimeout(() => onSuccess(result.session), 450);
    } else {
      setMascotState("shrug");
      error.classList.add("is-error");
      error.textContent =
        result.reason === "class"
          ? "That class code doesn't match. Check with your teacher and try again."
          : "That student code doesn't look right. It should look like MATH-4821.";
      // No auto-focus here: focusing the student field would immediately switch the
      // mascot to "covering" and cover up the shrug before the student even sees it.
    }
  });

  card.append(mascotWrap, heading, sub, form);
  container.appendChild(card);
}
