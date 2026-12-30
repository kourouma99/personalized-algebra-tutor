/*
  researchLog.js — the ONE place the research log is made and stored.

  Every event in the app (answers, hints, navigation, ...) goes through log(). This file
  adds the same context to each entry (session, class and student codes, concept, interest,
  step, timing, dev flag) and hands it to a storage adapter. Today the adapter keeps the
  log in memory and in localStorage. To use a database later, write another adapter with
  the same three functions and call setStorage(); nothing else in the app changes.

    adapter = { append(entry), load() -> entries[], clear(), flush() }

  PRIVACY: entries never contain a name or an email. The only identifiers are
    sessionId    random, made at sign-in (a new sign-in is a new session), and
    classCode / studentCode   the two codes typed on the sign-in screen (views/signIn.js);
                 main.js passes them to setParticipant(). Anything that is not a short code of
                 letters, digits, - or _ (an email, a name with spaces) is ignored.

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
    session_start      (nothing extra)
    session_end        reason ("sign_out" | "pagehide"), activeMs, stepTimesMs
    new_scenario       reason ("initial" | "sign_in" | "button" | "complete_card" | "concept" | "interest"), params
    concept_change     from, to
    interest_change    from, to (the typed text for a custom interest), custom
    step_nav           method ("next" | "back" | "step_bar" | "skip"), fromStep, toStep, fromIndex, toIndex, timeOnStepMs
    answer             item, answer, correct, attempt, hintsUsed, timeOnItemMs, timeOnStepMs
    reanswer           the same, for another answer after a correct one (reanswer: true); an identical one within 3 s of the previous answer is not logged
    hint               item, hint (1 or 2), attempt, timeOnItemMs, timeOnStepMs
    reveal             item, attempt, hintsUsed, timeOnItemMs, timeOnStepMs
    skip               unfinished (item ids), attempts and hintsUsed on the step so far, timeOnStepMs
    step_return        status ("skipped" | "unfinished": the step the student came back to), unanswered
                       (item ids), attempts, hintsUsed, method
    step_leave_unfinished   the step was left with parts unanswered: unanswered (item ids),
                       total (items in the step), attempts, hintsUsed, method
    skip_completed     a step that was skipped is now finished: attempts, hintsUsed
    worksheet_state    reason ("complete" | "hidden" | "pagehide" | "sign_out" | "new_scenario" | ...),
                       steps [{ step, status, attempts, hintsUsed, unanswered }], counts. status is
                       completed | skipped | skipped_then_completed | unfinished | not_reached.
                       Logged when the worksheet is finished, before a new scenario replaces it, and
                       when the page is hidden or closed (only if it changed since the last one)
    autofill           items
    helper_open / helper_close   helper ("formula": the formula helper button), step it was on
  auto: true marks answers entered by the dev-mode Auto-answer button.
*/

const VERSION = 1;
const LOG_KEY = "tutor.research.log";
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

/*
  serverStorageAdapter — keeps the full log in localStorage (so entries()/export still
  work offline, unchanged) and ALSO queues every appended entry to send to the server in
  batches: every flushIntervalMs, and on flush()/pagehide. Entries stay in the (localStorage
  -backed) pending queue until the server confirms the batch, so nothing is lost if the
  page is closed, or the network drops, before they're sent — the next flush retries them.

  Only sends when window.fetch exists (a real browser). This also keeps it inert under
  jsdom page tests, which don't implement fetch on window.
*/
export function serverStorageAdapter({ url = "/api/log", flushIntervalMs = 5000, key = LOG_KEY, pendingKey = `${LOG_KEY}.pending` } = {}) {
  const local = localStorageAdapter(key);
  let pending = readPending();
  let timer = null;
  let sending = false;

  function readPending() {
    try {
      const saved = JSON.parse(safeStorage("localStorage")?.getItem(pendingKey) ?? "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }
  function savePending() {
    try {
      safeStorage("localStorage")?.setItem(pendingKey, JSON.stringify(pending));
    } catch {
      // storage full or blocked: the queue stays in memory for this page's lifetime
    }
  }
  function scheduleFlush() {
    clearTimeout(timer);
    timer = setTimeout(adapter.flush, flushIntervalMs);
    timer?.unref?.(); // never keep a Node test process alive for this
  }
  async function send(batch) {
    const fetchFn = globalThis.window?.fetch;
    if (!fetchFn) return false;
    try {
      const res = await fetchFn.call(globalThis.window, url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: batch }),
        keepalive: true, // lets the request finish even if the page is unloading (pagehide)
      });
      return res.ok;
    } catch {
      return false; // offline, or the server is unreachable: stays queued
    }
  }

  const adapter = {
    load: local.load,
    append(entry) {
      local.append(entry);
      pending.push(entry);
      savePending();
      scheduleFlush();
    },
    async flush() {
      clearTimeout(timer);
      local.flush();
      if (sending || pending.length === 0) return;
      sending = true;
      const batch = pending.slice();
      const ok = await send(batch);
      if (ok) {
        pending = pending.slice(batch.length); // only drop what this batch actually covered
        savePending();
      }
      sending = false;
      if (pending.length > 0) scheduleFlush();
    },
    clear() {
      clearTimeout(timer);
      local.clear();
      pending = [];
      savePending();
    },
  };

  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("pagehide", () => adapter.flush());
  }
  return adapter;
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

// The codes from the sign-in screen; anything that is not a short code is dropped
export function setParticipant({ classCode, studentCode } = {}) {
  session.participant = { classCode: cleanCode(classCode), studentCode: cleanCode(studentCode) };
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

const DOUBLE_ANSWER_MS = 3000;
let lastAnswer = {}; // item -> { answer, at } for the latest stored answer

function isDoubleAnswer(entry) {
  if (!(entry.reanswer && entry.type === "answer" && entry.item)) return false;
  const prev = lastAnswer[entry.item];
  return Boolean(prev) && prev.answer === entry.answer && now() - prev.at <= DOUBLE_ANSWER_MS;
}

/*
  Adds the context to `entry` and stores it. Returns the stored entry (or, with no session
  yet, the entry with empty identifiers, which is NOT stored).
*/
export function log(entry) {
  tick();
  // a re-answer identical to the previous answer for that item, within 3 s, is a double click: not logged
  const dupe = isDoubleAnswer(entry);
  const ctx = getContext();
  const type = entry.reanswer && entry.type === "answer" ? "reanswer" : entry.type;
  const stepId = entry.step ?? ctx.step ?? null;
  if (type === "new_scenario" && session.id) session.scenario += 1; // scenarios are counted from 1

  const full = {
    v: VERSION,
    seq: session.id && !dupe ? ++session.seq : null,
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
  delete full.attempts; // the log has one column for this: "attempt"
  if (entry.attempts !== undefined) full.attempt = entry.attempts;
  if (entry.item) full.timeOnItemMs = Math.round(clock.itemMs[entry.item] ?? 0);
  if (stepId) full.timeOnStepMs = Math.round(clock.stepMs[stepId] ?? 0);

  if (!session.id || dupe) return full; // nobody is signed in, or a double click: nothing is stored
  if (type === "answer" || type === "reanswer") lastAnswer[entry.item] = { answer: entry.answer, at: now() };
  storage.append(full);
  if (type === "new_scenario") { resetClocks(); lastAnswer = {}; } // times are per scenario (the next redraw syncs the clocks)
  return full;
}

export function startSession({ dev = false } = {}) {
  session.id = newSessionId();
  session.dev = Boolean(dev);
  session.seq = 0;
  session.scenario = 0;
  lastAnswer = {};
  session.startedAt = now();
  resetClocks();
  clock.totalMs = 0;
  clock.last = now();
  sync();
  return log({ type: "session_start" });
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

// Column order for the CSV: the common fields first, then anything else (sorted).
const CSV_FIRST = ["v", "seq", "time", "sessionId", "classCode", "studentCode", "dev", "scenario", "concept",
  "interest", "customInterest", "variant", "representFormat", "stepIndex", "step", "type",
  "item", "answer", "correct", "attempt", "hintsUsed", "timeOnItemMs", "timeOnStepMs"];

function csvCell(value) {
  if (value === undefined || value === null) return "";
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  // Excel runs text that starts with = + - @ as a formula; a leading ' keeps it text (plain numbers are fine)
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

// One row per entry, a header row first, CRLF line ends, a UTF-8 byte-order mark so Excel reads it right.
export function exportCsv() {
  const rows = storage.load();
  const extra = new Set();
  for (const r of rows) for (const k of Object.keys(r)) if (!CSV_FIRST.includes(k)) extra.add(k);
  const cols = [...CSV_FIRST, ...[...extra].sort()];
  const lines = [cols.join(",")];
  for (const r of rows) lines.push(cols.map((c) => csvCell(r[c])).join(","));
  return "\ufeff" + lines.join("\r\n") + "\r\n";
}
export function flush() {
  storage.flush();
}
export function clearLog() {
  storage.clear();
}
