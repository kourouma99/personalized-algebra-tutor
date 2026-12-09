/*
  authClient.js — ALL sign-in logic lives here (an "adapter", like views/graph.js is for JSXGraph).

  This is a DEMO MOCK. There are no real accounts yet:
    - One known demo account: demo@udmercy.edu, password "demo123".
    - New sign-ups are remembered in sessionStorage by EMAIL + NAME ONLY (the tab's memory,
      gone when the tab closes). Passwords are NEVER stored anywhere; any non-empty password
      is accepted for a demo account made in this tab.
    - The signed-in person (email + name) is also kept in sessionStorage.

  Later this file will call the Express server instead (fetch to /api/...). Keep the function
  names, arguments and results the same and nothing else in the app has to change.
  Every function is async for that reason.
*/

export const DEMO_ACCOUNT = { email: "demo@udmercy.edu", name: "Demo Student" };
const DEMO_PASSWORD = "demo123"; // the one known demo account (a public demo value, not a secret)

const ACCOUNTS_KEY = "tutor.demo.accounts"; // [{ email, name }]
const SESSION_KEY = "tutor.demo.session"; // { email, name }

// sessionStorage, or a plain object when there is none (e.g. in Node tests)
const fallback = new Map();
function store() {
  const real = globalThis.window?.sessionStorage ?? globalThis.sessionStorage;
  if (real) return real;
  return {
    getItem: (k) => (fallback.has(k) ? fallback.get(k) : null),
    setItem: (k, v) => fallback.set(k, String(v)),
    removeItem: (k) => fallback.delete(k),
  };
}

function read(key, empty) {
  try {
    const text = store().getItem(key);
    return text ? JSON.parse(text) : empty;
  } catch {
    return empty;
  }
}

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

// Something@something.something, no spaces. (The server will check properly later.)
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(normalizeEmail(email));
}

function findAccount(email) {
  const key = normalizeEmail(email);
  if (key === DEMO_ACCOUNT.email) return { ...DEMO_ACCOUNT, demo: true };
  return read(ACCOUNTS_KEY, []).find((a) => a.email === key) ?? null;
}

function remember(user) {
  store().setItem(SESSION_KEY, JSON.stringify({ email: user.email, name: user.name }));
}

// The signed-in user { email, name }, or null
export function currentUser() {
  const user = read(SESSION_KEY, null);
  return user?.email && user?.name ? user : null;
}

// { valid: false } for something that is not an email, else { valid: true, exists }
export async function checkEmail(email) {
  if (!isValidEmail(email)) return { valid: false, exists: false };
  return { valid: true, exists: findAccount(email) !== null };
}

// { ok: true, user } or { ok: false, reason: "no-account" | "wrong-password" | "empty-password" }
export async function signIn(email, password) {
  const account = findAccount(email);
  if (!account) return { ok: false, reason: "no-account" };
  if (!password) return { ok: false, reason: "empty-password" };
  // Only the demo account has a real password. Accounts made in this tab never stored one.
  if (account.demo && password !== DEMO_PASSWORD) return { ok: false, reason: "wrong-password" };
  const user = { email: account.email, name: account.name };
  remember(user);
  return { ok: true, user };
}

// { ok: true, user } or { ok: false, reason: "invalid-email" | "exists" | "empty-name" | "empty-password" }
export async function signUp({ email, name, password }) {
  if (!isValidEmail(email)) return { ok: false, reason: "invalid-email" };
  if (findAccount(email)) return { ok: false, reason: "exists" };
  const cleanName = String(name ?? "").trim();
  if (!cleanName) return { ok: false, reason: "empty-name" };
  if (!password) return { ok: false, reason: "empty-password" };
  // email + name only: the password is not kept
  const user = { email: normalizeEmail(email), name: cleanName };
  store().setItem(ACCOUNTS_KEY, JSON.stringify([...read(ACCOUNTS_KEY, []), user]));
  remember(user);
  return { ok: true, user };
}

export async function signOut() {
  store().removeItem(SESSION_KEY);
}
