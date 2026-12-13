/**
 * model.js — record shapes, defaults and dates.
 * Pure functions only (no DOM, no IndexedDB) so they are easy to reason about.
 */
import { ERROR_TYPES, STATUSES, PRACTICE_TYPES, SUBJECTS } from './config.js?v=202612131724';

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
  const status = o.status === 'mastered' ? 'mastered' : 'open';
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
    prompt: o.prompt || '',         // the question, or a pointer to it (e.g. "P1 Q14")
    myReason: o.myReason || '',
    correctReasoning: o.correctReasoning || '',
    source: o.source == null ? '' : String(o.source).trim(), // where it came from, e.g. "Bluebook practice test 4" (SAT)
    myAnswer: o.myAnswer == null ? '' : String(o.myAnswer).trim(),           // SAT: the choice you picked, e.g. "B"
    correctAnswer: o.correctAnswer == null ? '' : String(o.correctAnswer).trim(), // SAT: the right one, e.g. "C"
    // SAT "Redo" tries: [{ at, answer, ok }] (see redo.js)
    redos: Array.isArray(o.redos) ? o.redos.filter(r => r && r.at).map(r => ({ at: String(r.at), answer: String(r.answer ?? ''), ok: !!r.ok })) : [],
    status,                          // older backups may say "retesting": that counts as open
    // When it was mastered (for the weekly report). Older records fall back to their last edit.
    masteredAt: status === 'mastered' ? (o.masteredAt || o.updatedAt || created) : '',
    createdAt: created,
    updatedAt: new Date().toISOString(),
  };
}

/** A word in the SAT word list (kept in settings.satWords). */
export function makeWord(o = {}) {
  return {
    id: o.id || newId('sat-w'),
    word: String(o.word ?? '').trim(),
    meaning: String(o.meaning ?? '').trim(),
    example: String(o.example ?? '').trim(),
    mistakeId: o.mistakeId ? String(o.mistakeId) : '', // the question it came from, if any
    streak: Number(o.streak) || 0,                    // "I knew it" in a row
    known: !!o.known,                                  // known after 2 in a row
    addedAt: o.addedAt || new Date().toISOString(),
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

/* ---------- Lookups ---------- */
export const validIds = {
  subject: new Set(SUBJECTS.map(s => s.id)),
  errorType: new Set(ERROR_TYPES.map(e => e.id)),
  status: new Set(STATUSES.map(s => s.id)),
  practiceType: new Set(PRACTICE_TYPES.map(p => p.id)),
};
