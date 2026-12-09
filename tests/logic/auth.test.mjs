// Demo auth adapter (js/auth/authClient.js). Run with `npm test`.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT as dir } from "../helpers.mjs";

// a stand-in for sessionStorage that lets the test look at everything that was stored
const data = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem: (k, v) => data.set(k, String(v)),
  removeItem: (k) => data.delete(k),
};
const auth = await import(pathToFileURL(path.join(dir, "js/auth/authClient.js")).href);

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// emails
for (const bad of ["", "   ", "nope", "a@b", "a b@c.com", "@c.com", "a@.com", null, undefined]) {
  ok(!auth.isValidEmail(bad), `not an email: ${JSON.stringify(bad)}`);
  ok((await auth.checkEmail(bad)).valid === false, `checkEmail rejects ${JSON.stringify(bad)}`);
}
for (const good of ["demo@udmercy.edu", "  Demo@UDMercy.edu ", "a.b+c@school.co.uk"]) ok(auth.isValidEmail(good), `email: ${good}`);
ok((await auth.checkEmail("demo@udmercy.edu")).exists === true, "demo email is known");
ok((await auth.checkEmail("  DEMO@udmercy.EDU ")).exists === true, "known email ignores case and spaces");
ok((await auth.checkEmail("new@school.edu")).exists === false, "other emails are new");

// the demo account
ok(auth.currentUser() === null, "nobody signed in at first");
ok((await auth.signIn("demo@udmercy.edu", "wrong")).reason === "wrong-password", "wrong password");
ok((await auth.signIn("demo@udmercy.edu", "")).reason === "empty-password", "empty password");
ok((await auth.signIn("nobody@school.edu", "demo123")).reason === "no-account", "no such account");
ok(auth.currentUser() === null, "failed sign-ins sign nobody in");
const demo = await auth.signIn("Demo@udmercy.edu", "demo123");
ok(demo.ok && demo.user.email === "demo@udmercy.edu" && demo.user.name, "demo sign-in");
ok(auth.currentUser().email === "demo@udmercy.edu", "session remembered");
await auth.signOut();
ok(auth.currentUser() === null, "signed out");

// new accounts: email + name only, never the password
const SECRET = "my-very-secret-password-42";
ok((await auth.signUp({ email: "bad", name: "A", password: SECRET })).reason === "invalid-email", "sign-up needs an email");
ok((await auth.signUp({ email: "kim@school.edu", name: "  ", password: SECRET })).reason === "empty-name", "sign-up needs a name");
ok((await auth.signUp({ email: "kim@school.edu", name: "Kim", password: "" })).reason === "empty-password", "sign-up needs a password");
ok((await auth.signUp({ email: "demo@udmercy.edu", name: "Kim", password: SECRET })).reason === "exists", "demo email is taken");
ok(auth.currentUser() === null && data.size === 0, "failed sign-ups store nothing");
const kim = await auth.signUp({ email: "Kim@School.edu", name: " Kim Lee ", password: SECRET });
ok(kim.ok && kim.user.email === "kim@school.edu" && kim.user.name === "Kim Lee", "sign-up");
ok(auth.currentUser().name === "Kim Lee", "signed in after sign-up");
ok((await auth.checkEmail("kim@school.edu")).exists === true, "the new account is known");
ok((await auth.signUp({ email: "kim@school.edu", name: "Again", password: "x" })).reason === "exists", "no second account");
for (const [key, value] of data) ok(!value.includes(SECRET) && !key.includes(SECRET), `the password is not stored (${key})`);
ok(JSON.stringify(JSON.parse(data.get("tutor.demo.accounts"))) === JSON.stringify([{ email: "kim@school.edu", name: "Kim Lee" }]), "accounts: email + name only");
ok(Object.keys(JSON.parse(data.get("tutor.demo.session"))).sort().join() === "email,name", "session: email + name only");
await auth.signOut();
ok((await auth.signIn("kim@school.edu", "anything")).ok, "demo accounts made in this tab accept any non-empty password");
ok(!JSON.stringify([...data]).includes("anything"), "that password is not stored either");
ok((await auth.signIn("kim@school.edu", "")).reason === "empty-password", "but not an empty one");

console.log(`All ${checks} auth checks passed.`);
