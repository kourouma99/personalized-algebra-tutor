/*
  userBar.js — the small bar under the page title once the student has signed in:
  who is signed in (the anonymous student code) and a Sign out button.

  GENERIC view: it only calls handlers.onSignOut(); main.js ends the research session and
  returns to the sign-in screen.

  Draws into #user-bar in index.html.
*/

export function renderUserBar({ session, onSignOut, researchTools }) {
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

  // Research export: only when main.js passes researchTools (?dev=1 or a teacher code)
  if (researchTools) bar.append(buildResearchTools(researchTools));
}

/*
  Export log + Clear log (with a confirm step).
  researchTools = { count(): number, onExport(): void, onClear(): void }
*/
function buildResearchTools({ count, onExport, onClear }) {
  const box = document.createElement("span");
  box.className = "research-tools";

  const showButtons = () => {
    box.textContent = "";
    const exp = document.createElement("button");
    exp.type = "button";
    exp.className = "btn btn-small btn-secondary";
    exp.id = "export-log-btn";
    exp.textContent = "Export log";
    exp.addEventListener("click", onExport);

    const clr = document.createElement("button");
    clr.type = "button";
    clr.className = "btn btn-small btn-secondary";
    clr.id = "clear-log-btn";
    clr.textContent = "Clear log";
    clr.addEventListener("click", showConfirm);
    box.append(exp, clr);
  };

  const showConfirm = () => {
    box.textContent = "";
    const q = document.createElement("span");
    q.className = "user-who";
    q.textContent = `Delete all ${count()} log entries? This cannot be undone.`;

    const yes = document.createElement("button");
    yes.type = "button";
    yes.className = "btn btn-small";
    yes.id = "clear-log-confirm";
    yes.textContent = "Yes, clear";
    yes.addEventListener("click", () => {
      onClear();
      showButtons();
    });

    const no = document.createElement("button");
    no.type = "button";
    no.className = "btn btn-small btn-secondary";
    no.id = "clear-log-cancel";
    no.textContent = "Cancel";
    no.addEventListener("click", showButtons);
    box.append(q, yes, no);
  };

  showButtons();
  return box;
}
