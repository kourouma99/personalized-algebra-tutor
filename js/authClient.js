/*
  authClient.js — anonymous sign-in: a class code and a student code, no email, no
  name, no password. This is the ONLY file that knows how sign-in is checked, so a
  real backend can replace it later (swap this file for one that calls a server)
  without any other file changing: views/signIn.js only calls signIn() and reads
  the { ok, reason, session } shape below.

  Demo codes only, for now:
    class code    DEMO (case-insensitive)
    student code  two to ten letters, a dash, then 3-6 digits, e.g. MATH-4821
    TEACHER       a class code that marks the session as a teacher's (shows the research
                  export tools). Demo only: this check runs in the browser, so it is NOT
                  secure; a real backend must decide who is a teacher.
*/

const DEMO_CLASS_CODES = ["DEMO"];
const TEACHER_CLASS_CODES = ["TEACHER"];
const STUDENT_CODE_RE = /^[A-Z]{2,10}-\d{3,6}$/;

export function normalizeClassCode(raw) {
  return String(raw ?? "").trim().toUpperCase();
}

export function normalizeStudentCode(raw) {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

// A student code that LOOKS right but hasn't necessarily been checked against anything
export function looksLikeStudentCode(raw) {
  return STUDENT_CODE_RE.test(normalizeStudentCode(raw));
}

/*
  Checks a class code + student code. Returns:
    { ok: true, session: { classCode, studentCode } }
    { ok: false, reason: "class" | "student" }  -- which field was wrong
*/
export function signIn(classCodeRaw, studentCodeRaw) {
  const classCode = normalizeClassCode(classCodeRaw);
  const studentCode = normalizeStudentCode(studentCodeRaw);

  const teacher = TEACHER_CLASS_CODES.includes(classCode);
  if (!teacher && !DEMO_CLASS_CODES.includes(classCode)) return { ok: false, reason: "class" };
  if (!looksLikeStudentCode(studentCode)) return { ok: false, reason: "student" };
  return { ok: true, session: { classCode, studentCode, ...(teacher && { teacher: true }) } };
}
