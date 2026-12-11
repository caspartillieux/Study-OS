/**
 * model.js — record shapes, defaults, dates, and the spaced-retest rule.
 * Pure functions only (no DOM, no IndexedDB) so they are easy to reason about.
 */
import { ERROR_TYPES, STATUSES, PRACTICE_TYPES, SPACING, SUBJECTS } from './config.js?v=202612111930';

/* ---------- Dates: always local "YYYY-MM-DD" strings ---------- */

export function todayISO(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Parse "YYYY-MM-DD" as a *local* date (new Date('2026-12-09') would be UTC). */
export function parseISO(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function addDays(iso, n) {
  const d = parseISO(iso); d.setDate(d.getDate() + n); return todayISO(d);
}
export function daysBetween(fromISO, toISO) {
  return Math.round((parseISO(toISO) - parseISO(fromISO)) / 86400000);
}
export function isValidISO(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseISO(s));
}
/** "9 Dec 2026" (UK style) */
export function fmtDate(iso) {
  if (!iso) return '';
  return parseISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* ---------- IDs ---------- */

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}
/** Random id for records made in the app (imported records keep their own ids). */
export function newId(prefix) {
  const rnd = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 8);
  return `${prefix}-${todayISO().replace(/-/g, '')}-${rnd}`;
}

/* ---------- Record factories (fill defaults, keep known fields) ---------- */

export function makeTest(o = {}) {
  return {
    id: o.id || newId(`${o.subject || 'x'}-test`),
    subject: o.subject,
    date: o.date || todayISO(),
    name: o.name || '',
    score: numOrNull(o.score),
    maxScore: numOrNull(o.maxScore),
    grade: o.grade == null ? '' : String(o.grade),
    // SAT only (optional): section scores, e.g. { math: 690, rw: 630 }
    sections: o.sections && typeof o.sections === 'object' ? o.sections : null,
    notes: o.notes || '',
    createdAt: o.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function makeMistake(o = {}) {
  const created = o.createdAt || new Date().toISOString();
  return {
    id: o.id || newId(`${o.subject || 'x'}-m`),
    testId: o.testId || '',
    subject: o.subject,
    questionNumber: o.questionNumber == null ? '' : String(o.questionNumber),
    marksLost: numOrNull(o.marksLost) ?? 1,
    marksAvailable: numOrNull(o.marksAvailable) ?? 1,
    topic: o.topic || '',           // Bio: theme · SAT: domain
    subtopic: o.subtopic || '',     // Bio: e.g. "C1.1 Enzymes" · SAT: skill
    difficulty: o.difficulty || '', // SAT: Easy / Medium / Hard
    questionType: o.questionType || '',
    errorType: o.errorType || 'knowledge_gap',
    prompt: o.prompt || '',         // the question (or a pointer to it) shown first in the retest quiz
    myReason: o.myReason || '',
    correctReasoning: o.correctReasoning || '',
    status: o.status || 'open',
    nextRetest: o.nextRetest || addDays(created.slice(0, 10), SPACING.intervals[0]),
    streak: Number(o.streak) || 0,  // correct-in-a-row count
    retestHistory: Array.isArray(o.retestHistory) ? o.retestHistory : [],
    createdAt: created,
    updatedAt: new Date().toISOString(),
  };
}

export function makePractice(o = {}) {
  return {
    id: o.id || newId(`${o.subject || 'x'}-p`),
    subject: o.subject,
    mistakeId: o.mistakeId || '',   // optional link to a mistake
    topic: o.topic || '',
    subtopic: o.subtopic || '',
    type: o.type || 'custom',       // sat_bank | ib_ref | custom | youtube
    title: o.title || '',
    content: o.content || '',       // custom: question text; ib_ref: free text
    markScheme: o.markScheme || '', // custom only
    url: o.url || '',               // youtube
    difficulty: o.difficulty || '', // sat_bank
    ib: o.ib && typeof o.ib === 'object' ? { session: o.ib.session || '', paper: o.ib.paper || '', question: o.ib.question || '' } : null,
    done: !!o.done,
    createdAt: o.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function numOrNull(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/* ---------- Spaced retest ---------- */

/** Is this mistake due for a retest on `today`? */
export function isDue(m, today = todayISO()) {
  return !!m.nextRetest && m.nextRetest <= today;
}

/**
 * Apply a retest result and return the updated mistake.
 *   got:    streak+1. streak 1 → next in 7 days (retesting).
 *           streak 2 → mastered, one last check in 21 days.
 *           Already mastered + got → stays mastered, no more retests.
 *   missed: streak 0, status retesting, next in 3 days.
 */
export function applyRetest(m, result, today = todayISO()) {
  const out = { ...m, retestHistory: [...(m.retestHistory || []), { date: today, result }], updatedAt: new Date().toISOString() };
  if (result === 'missed') {
    out.streak = 0; out.status = 'retesting'; out.nextRetest = addDays(today, SPACING.missReset);
  } else if (m.status === 'mastered') {
    out.streak = (m.streak || 0) + 1; out.nextRetest = '';
  } else {
    out.streak = (m.streak || 0) + 1;
    if (out.streak >= SPACING.masteredAfter) {
      out.status = 'mastered'; out.nextRetest = addDays(today, SPACING.intervals[2]);
    } else {
      out.status = 'retesting'; out.nextRetest = addDays(today, SPACING.intervals[Math.min(out.streak, 1)]);
    }
  }
  return out;
}

/* ---------- Lookups ---------- */
export const validIds = {
  subject: new Set(SUBJECTS.map(s => s.id)),
  errorType: new Set(ERROR_TYPES.map(e => e.id)),
  status: new Set(STATUSES.map(s => s.id)),
  practiceType: new Set(PRACTICE_TYPES.map(p => p.id)),
};
