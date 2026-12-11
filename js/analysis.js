/**
 * analysis.js — numbers derived from the log: weak spots, error-type
 * breakdowns, score trend. Pure functions over the store's data; used by
 * Overview, Weak spots, Practice and (Phase 3) the weekly report.
 */
import { ERROR_TYPES } from './config.js?v=202612111930';
import { mistakesFor, testsFor } from './store.js?v=202612111930';

const lost = m => Number(m.marksLost) || 0;

/**
 * Weak spots ranked by marks lost.
 * @param {string} sid subject id
 * @param {{includeMastered?: boolean}} opts  default: only mistakes not yet mastered
 * @returns [{ key, topic, subtopic, marksLost, count, open, byError: {errorId: marks}, mistakes }]
 */
export function weakSpots(sid, { includeMastered = false } = {}) {
  const map = new Map();
  for (const m of mistakesFor(sid)) {
    if (!includeMastered && m.status === 'mastered') continue;
    const key = `${m.topic}||${m.subtopic}`;
    if (!map.has(key)) map.set(key, { key, topic: m.topic, subtopic: m.subtopic, marksLost: 0, count: 0, open: 0, byError: {}, mistakes: [] });
    const w = map.get(key);
    w.marksLost += lost(m);
    w.count += 1;
    if (m.status !== 'mastered') w.open += 1;
    w.byError[m.errorType] = (w.byError[m.errorType] || 0) + lost(m);
    w.mistakes.push(m);
  }
  return [...map.values()].sort((a, b) => b.marksLost - a.marksLost || b.count - a.count);
}

/** Marks lost per error type, plus knowledge vs technique totals. */
export function errorBreakdown(sid, { includeMastered = true } = {}) {
  const ms = mistakesFor(sid).filter(m => includeMastered || m.status !== 'mastered');
  const rows = ERROR_TYPES.map(e => {
    const list = ms.filter(m => m.errorType === e.id);
    return { ...e, marks: list.reduce((a, m) => a + lost(m), 0), count: list.length };
  });
  const group = g => rows.filter(r => r.group === g).reduce((a, r) => a + r.marks, 0);
  return { rows, knowledge: group('knowledge'), technique: group('technique'), total: rows.reduce((a, r) => a + r.marks, 0) };
}

/** Score trend points: SAT uses the total score; IB uses percentage. */
export function scoreSeries(subj) {
  return testsFor(subj.id)
    .filter(t => t.score != null && (subj.kind === 'sat' || t.maxScore))
    .map(t => ({
      date: t.date,
      y: subj.kind === 'sat' ? Number(t.score) : Math.round(1000 * t.score / t.maxScore) / 10,
      test: t,
    }));
}

/** Status counts for the open vs mastered bar. */
export function statusCounts(sid) {
  const ms = mistakesFor(sid);
  return {
    open: ms.filter(m => m.status === 'open').length,
    retesting: ms.filter(m => m.status === 'retesting').length,
    mastered: ms.filter(m => m.status === 'mastered').length,
  };
}
