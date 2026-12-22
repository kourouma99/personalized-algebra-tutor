/*
  researchLog.js — the ONE place the research log is made and stored.

  Every event in the app (answers, hints, navigation, ...) goes through log(). This file
  adds the same context to each entry (session, class and student codes, concept, interest,
  step, timing, dev flag) and hands it to a storage adapter. Today the adapter keeps the
  log in memory and in localStorage. To use a database later, write another adapter with
  the same three functions and call setStorage(); nothing else in the app changes.

    adapter = { append(entry), load() -> entries[], clear(), flush() }

  PRIVACY: entries never contain a name or an email. The only identifiers are
    sessionId    random, made at sign-in (kept in the tab's sessionStorage so a reload of the
                 same tab continues the same session), and
    classCode / studentCode   short codes a teacher hands out. They come from the page URL
                 (?class=ABC&student=S07) and are remembered in localStorage. Anything that is
                 not a short code of letters, digits, - or _ (an email, a name with spaces)
                 is ignored.

  Time: the app tells this module what is on screen (setContext), and every event first adds
  the time since the previous event to the step and to the open item(s) that were on screen
  then. Time stops while the tab is hidden. timeOnItemMs / timeOnStepMs are totals for the
  current scenario (a table's cells are open at the same time, so each gets the full time).

  LOG FORMAT (v 1) — every entry:
    v, seq (1, 2, 3 ... in this session), time (ISO), sessionId, classCode, studentCode,
    dev (true with ?dev=1), scenario (1, 2, ... in this session),
    concept (id), interest (id or the typed text), customInterest (true if typed),
    variant (story variant), representFormat, stepIndex, step (id), type (below)
  plus, by type:
    session_start      resumed (true if this tab had a session already)
    session_end        reason ("sign_out" | "pagehide"), activeMs, stepTimesMs
    new_scenario       reason ("initial" | "sign_in" | "button" | "complete_card" | "concept" | "interest"), params
    concept_change     from, to
    interest_change    from, to (the typed text for a custom interest), custom
    step_nav           method ("next" | "back" | "step_bar" | "skip"), fromStep, toStep, fromIndex, toIndex, timeOnStepMs
    answer             item, answer, correct, attempt, hintsUsed, timeOnItemMs, timeOnStepMs
    reanswer           the same, for another answer after a correct one (reanswer: true)
    hint               item, hint (1 or 2), attempt, timeOnItemMs, timeOnStepMs
    reveal             item, attempt, hintsUsed, timeOnItemMs, timeOnStepMs
    skip               unfinished (item ids), timeOnStepMs
    autofill           items
    helper_open / helper_close   helper (a name; no helper panel exists yet)
  auto: true marks answers entered by the dev-mode Auto-answer button.
*/

const VERSION = 1;
const LOG_KEY = "tutor.research.log";
const PARTICIPANT_KEY = "tutor.research.participant";
const SESSION_KEY = "tutor.research.sessionId";
const CODE = /^[A-Za-z0-9_-]{1,32}$/;

// ---------- storage adapters ----------

function safeStorage(kind) {
  try {
    return globalThis.window?.[kind] ?? globalThis[kind] ?? null;
  } catch {
    return null; // e.g. blocked by the browser
  }
}

// In memory, mirrored to localStorage (written a moment after the last event, and on flush())
export function localStorageAdapter(key = LOG_KEY, delayMs = 300) {
  let cache = null;
  let timer = null;
  const adapter = {
    load() {
      if (cache) return cache;
      try {
        const saved = JSON.parse(safeStorage("localStorage")?.getItem(key) ?? "[]");
        cache = Array.isArray(saved) ? saved : [];
      } catch {
        cache = [];
      }
      return cache;
    },
    append(entry) {
      adapter.load().push(entry);
      clearTimeout(timer);
      timer = setTimeout(adapter.flush, delayMs);
    },
    flush() {
      clearTimeout(timer);
      if (!cache) return;
      try {
        safeStorage("localStorage")?.setItem(key, JSON.stringify(cache));
      } catch {
        // storage full or blocked: the log stays in memory
      }
    },
    clear() {
      clearTimeout(timer);
      cache = [];
      try {
        safeStorage("localStorage")?.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
  return adapter;
}

let storage = localStorageAdapter();
export function setStorage(adapter) {
  storage = adapter;
}

// ---------- context and clocks ----------

let getContext = () => ({});
/*
  main.js gives a function returning what is on screen right now:
    { concept, interest, customInterest, variant, representFormat, stepIndex, step, activeItems }
  activeItems = ids of the unfinished items the student can see (for the time on each item).
*/
export function setContext(fn) {
  getContext = fn;
}

const session = { id: null, dev: false, seq: 0, startedAt: 0, scenario: 0, participant: { classCode: null, studentCode: null } };
const clock = { last: null, step: null, items: [], stepMs: {}, itemMs: {}, totalMs: 0 };

const now = () => Date.now();

// Adds the time since the last event to what was on screen during it
function tick() {
  const t = now();
  if (clock.last !== null && clock.step) {
    const dt = t - clock.last;
    clock.stepMs[clock.step] = (clock.stepMs[clock.step] ?? 0) + dt;
    for (const item of clock.items) clock.itemMs[item] = (clock.itemMs[item] ?? 0) + dt;
    clock.totalMs += dt;
  }
  clock.last = session.id ? t : null;
}

/*
  Call after the screen changes (main.js does this at the end of every redraw): the time
  up to now goes to what WAS on screen, and the clocks continue with what is on screen NOW.
*/
export function sync() {
  if (!session.id) return;
  tick();
  const ctx = getContext();
  clock.step = ctx.step ?? null;
  clock.items = ctx.activeItems ?? [];
}

function resetClocks() {
  clock.stepMs = {};
  clock.itemMs = {};
}

// Pause while the tab is hidden, so time away is not counted
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", () => {
    if (!session.id) return;
    if (document.hidden) {
      tick();
      clock.last = null;
    } else {
      clock.last = now();
    }
  });
}

// ---------- participant codes ----------

function cleanCode(value) {
  return typeof value === "string" && CODE.test(value.trim()) ? value.trim() : null;
}

export function setParticipant({ classCode, studentCode } = {}) {
  session.participant = { classCode: cleanCode(classCode), studentCode: cleanCode(studentCode) };
  try {
    safeStorage("localStorage")?.setItem(PARTICIPANT_KEY, JSON.stringify(session.participant));
  } catch {
    // ignore
  }
}

// ?class=ABC&student=S07 sets the codes; without them the last saved ones are used
export function loadParticipant(search = "") {
  const params = new URLSearchParams(search);
  if (params.has("class") || params.has("student")) {
    setParticipant({ classCode: params.get("class"), studentCode: params.get("student") });
    return session.participant;
  }
  try {
    const saved = JSON.parse(safeStorage("localStorage")?.getItem(PARTICIPANT_KEY) ?? "null");
    if (saved) session.participant = { classCode: cleanCode(saved.classCode), studentCode: cleanCode(saved.studentCode) };
  } catch {
    // ignore
  }
  return session.participant;
}

// ---------- the log ----------

function newSessionId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid;
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

export function sessionId() {
  return session.id;
}

/*
  Adds the context to `entry` and stores it. Returns the stored entry (or, with no session
  yet, the entry with empty identifiers, which is NOT stored).
*/
export function log(entry) {
  tick();
  const ctx = getContext();
  const type = entry.reanswer && entry.type === "answer" ? "reanswer" : entry.type;
  const stepId = entry.step ?? ctx.step ?? null;
  if (type === "new_scenario" && session.id) session.scenario += 1; // scenarios are counted from 1

  const full = {
    v: VERSION,
    seq: session.id ? ++session.seq : null,
    time: entry.time ?? new Date().toISOString(),
    sessionId: session.id,
    classCode: session.participant.classCode,
    studentCode: session.participant.studentCode,
    dev: session.dev,
    scenario: session.scenario,
    concept: ctx.concept ?? null,
    interest: ctx.interest ?? null,
    customInterest: Boolean(ctx.customInterest),
    variant: ctx.variant ?? null,
    representFormat: ctx.representFormat ?? null,
    stepIndex: ctx.stepIndex ?? null,
    ...entry,
    step: stepId,
    type,
  };
  if (entry.attempts !== undefined) full.attempt = entry.attempts;
  if (entry.item) full.timeOnItemMs = Math.round(clock.itemMs[entry.item] ?? 0);
  if (stepId) full.timeOnStepMs = Math.round(clock.stepMs[stepId] ?? 0);

  if (!session.id) return full; // nobody is signed in: nothing is stored
  storage.append(full);
  if (type === "new_scenario") resetClocks(); // times are per scenario (the next redraw syncs the clocks)
  return full;
}

export function startSession({ dev = false } = {}) {
  const store = safeStorage("sessionStorage");
  let id = null;
  try {
    id = store?.getItem(SESSION_KEY) ?? null;
  } catch {
    id = null;
  }
  const resumed = Boolean(id);
  session.id = id ?? newSessionId();
  session.dev = Boolean(dev);
  session.seq = 0;
  session.scenario = 0;
  session.startedAt = now();
  resetClocks();
  clock.totalMs = 0;
  clock.last = now();
  try {
    store?.setItem(SESSION_KEY, session.id);
  } catch {
    // ignore
  }
  sync();
  return log({ type: "session_start", resumed });
}

export function endSession(reason) {
  if (!session.id) return null;
  tick();
  const entry = log({
    type: "session_end",
    reason,
    activeMs: Math.round(clock.totalMs),
    stepTimesMs: Object.fromEntries(Object.entries(clock.stepMs).map(([k, v]) => [k, Math.round(v)])),
  });
  storage.flush();
  if (reason === "sign_out") {
    // a new sign-in is a new session
    try {
      safeStorage("sessionStorage")?.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }
  session.id = null;
  clock.last = null;
  clock.step = null;
  clock.items = [];
  return entry;
}

export function logHelper(helper, open) {
  return log({ type: open ? "helper_open" : "helper_close", helper });
}

// ---------- reading the log ----------

export function entries() {
  return [...storage.load()];
}
export function exportJson() {
  return JSON.stringify(storage.load(), null, 2);
}
export function flush() {
  storage.flush();
}
export function clearLog() {
  storage.clear();
}
