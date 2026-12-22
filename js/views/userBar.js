/*
  userBar.js — the small bar under the page title once the student has signed in:
  who is signed in (the anonymous student code) and a Sign out button.

  GENERIC view: it only calls handlers.onSignOut(); main.js ends the research session and
  returns to the sign-in screen.

  Draws into #user-bar in index.html.
*/

export function renderUserBar({ session, onSignOut }) {
  const bar = document.getElementById("user-bar");
  if (!bar) return;
  bar.textContent = "";
  bar.hidden = !session;
  if (!session) return;

  const who = document.createElement("span");
  who.className = "user-who";
  who.textContent = `Signed in as ${session.studentCode}`;

  const out = document.createElement("button");
  out.type = "button";
  out.className = "btn btn-small btn-secondary";
  out.id = "sign-out-btn";
  out.textContent = "Sign out";
  out.addEventListener("click", onSignOut);

  bar.append(who, out);
}
