/**
 * redo.js — the rules behind "Redo" for SAT mistakes (no DOM here).
 *
 * Each try is saved on the mistake: redos: [{ at: ISO time, answer, ok }].
 *
 *  - A mistake is mastered after two correct redos at least GAP_DAYS apart,
 *    with no wrong redo in between. A wrong redo starts the count again,
 *    and reopens a mistake that was already mastered.
 *  - When a question is due again:
 *      never redone        → now
 *      last redo was wrong → the next day
 *      one correct redo    → GAP_DAYS after it
 */
import { todayISO, addDays, daysBetween } from './model.js?v=202612131724';

export const GAP_DAYS = 3;
const dayOf = iso => todayISO(new Date(iso));
const redosOf = m => (Array.isArray(m.redos) ? m.redos : []);

/** The current run of correct redos (everything after the last wrong one). */
function run(m) {
  const rs = redosOf(m);
  let i = rs.length;
  while (i > 0 && rs[i - 1].ok) i--;
  return rs.slice(i);
}

/**
 * Where a mistake stands:
 *   { tries, right: 0|1 (correct redos counted toward the 2), next: 'YYYY-MM-DD', due, last }
 */
export function redoState(m, today = todayISO()) {
  const rs = redosOf(m);
  const r = run(m);
  const last = rs[rs.length - 1] || null;
  const next = !last ? today
    : !last.ok ? addDays(dayOf(last.at), 1)
    : addDays(dayOf(r[0].at), GAP_DAYS);
  return {
    tries: rs.length,
    right: r.length ? 1 : 0,
    next,
    due: m.status !== 'mastered' && next <= today,
    last,
  };
}

/**
 * Record one redo. Returns { rec, mastered, reopened } — `rec` is the
 * updated mistake (not saved yet).
 */
export function applyRedo(m, ok, answer = '', now = new Date()) {
  const at = now.toISOString();
  const rec = { ...m, redos: [...redosOf(m), { at, answer: String(answer ?? '').slice(0, 60), ok: !!ok }], updatedAt: at };
  let mastered = false, reopened = false;
  if (ok && m.status !== 'mastered') {
    const r = run(rec);
    if (r.length >= 2 && daysBetween(dayOf(r[0].at), todayISO(now)) >= GAP_DAYS) {
      rec.status = 'mastered'; rec.masteredAt = at; mastered = true;
    }
  } else if (!ok && m.status === 'mastered') {
    rec.status = 'open'; rec.masteredAt = ''; reopened = true;
  }
  return { rec, mastered, reopened };
}

/* ---------- Checking an answer ---------- */

const norm = s => String(s ?? '').trim().toLowerCase()
  .replace(/[−–—]/g, '-').replace(/[\s,$]/g, '');
const num = s => {
  const t = norm(s);
  const f = t.match(/^(-?\d*\.?\d+)\/(-?\d*\.?\d+)$/);
  if (f) return Number(f[2]) ? Number(f[1]) / Number(f[2]) : NaN;
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : NaN;
};

/**
 * What counts as right, read from the saved correct answer:
 *   "C", "B (however,)", "A (y = 2x + 1)" → { choice: 'C' }   (multiple choice)
 *   "−12", "1,250", "7/2 (or 3.5)" → { values: [...] }
 *   "" → null (can't be checked: you say whether you got it)
 */
export function answerKey(correct) {
  const s = String(correct ?? '').trim();
  if (!s) return null;
  const letter = s.match(/^([A-D])(?=$|[\s(:.)])/);
  if (letter) return { choice: letter[1] };
  const values = [s.replace(/\s*\(.*\)\s*$/, '')];
  const alt = s.match(/\(\s*or\s+([^)]*)\)\s*$/i);
  if (alt) values.push(...alt[1].split(/\s+\/\s+|\s*,\s*|\s+or\s+/));
  return { values: values.map(v => v.trim()).filter(Boolean) };
}

/** true / false, or null when there's nothing to check against. */
export function checkAnswer(correct, given) {
  const key = answerKey(correct);
  if (!key) return null;
  if (key.choice) return norm(given).toUpperCase() === key.choice;
  const g = norm(given);
  if (!g) return false;
  return key.values.some(v => norm(v) === g || (Number.isFinite(num(v)) && Math.abs(num(v) - num(given)) < 1e-9));
}
