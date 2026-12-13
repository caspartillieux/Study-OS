/**
 * week.js — the numbers behind the weekly report: what happened in the last
 * 7 days (today and the 6 days before), per subject. Pure reads of the
 * store; used by the report sheet and by "Ask Claude" for all subjects.
 */
import { enabledSubjects, hasFeature, errorTypeById, nounFor } from './config.js?v=202612131730';
import { state, mistakesFor, testsFor } from './store.js?v=202612131730';
import { weakSpots } from './analysis.js?v=202612131730';
import { todayISO, addDays, fmtDate } from './model.js?v=202612131730';

const marks = list => list.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
/** The local calendar day of an ISO timestamp ("2026-12-11T09:30:00Z" → "2026-12-11"). */
const localDay = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? String(iso).slice(0, 10) : todayISO(d);
};
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function weekSummary(end = todayISO()) {
  const from = addDays(end, -6);
  const inWeek = day => !!day && day >= from && day <= end;
  const focusLog = state.settings.focusLog || [];

  const rows = enabledSubjects().map(subj => {
    const ms = mistakesFor(subj.id);
    const logged = ms.filter(m => inWeek(localDay(m.createdAt)));
    const mastered = ms.filter(m => m.status === 'mastered' && inWeek(localDay(m.masteredAt || m.updatedAt)));
    const knowledge = marks(logged.filter(m => errorTypeById(m.errorType)?.group === 'knowledge'));
    const lost = marks(logged);
    const open = ms.filter(m => m.status !== 'mastered');
    const tests = hasFeature(subj, 'tests') ? testsFor(subj.id).filter(t => inWeek(t.date)) : [];
    const focus = focusLog.filter(e => e.sid === subj.id && inWeek(e.date));
    return {
      subj, logged: logged.length, lost, knowledge, technique: lost - knowledge,
      mastered: mastered.length, tests, focus,
      openCount: open.length, openMarks: marks(open), spots: weakSpots(subj.id).slice(0, 3),
      active: logged.length + mastered.length + tests.length + focus.length > 0,
    };
  });
  const sum = k => rows.reduce((a, r) => a + (Array.isArray(r[k]) ? r[k].length : r[k]), 0);
  return {
    from, to: end, rows,
    totals: { logged: sum('logged'), lost: sum('lost'), mastered: sum('mastered'), tests: sum('tests'), focus: sum('focus') },
  };
}

const spotLabel = w => w.subtopic || `${w.topic} (general)`;

/** One subject's week as a sentence (used in the shared text and for Claude). */
export function rowText(r) {
  const parts = [];
  if (r.logged) parts.push(`${plural(r.logged, 'mistake')} logged (${plural(r.lost, 'mark')}: ${r.knowledge} knowledge, ${r.technique} technique)`);
  if (r.mastered) parts.push(`${r.mastered} mastered`);
  if (r.tests.length) parts.push(`${r.tests.length === 1 ? nounFor(r.subj).one : nounFor(r.subj).many}: ${r.tests.map(t => `${t.name}${t.score != null ? ` (${t.score}${t.maxScore && r.subj.kind !== 'sat' ? `/${t.maxScore}` : ''})` : ''}`).join(', ')}`);
  if (r.focus.length) parts.push(`focus topics done: ${r.focus.map(e => e.label).join(', ')}`);
  parts.push(`open now: ${plural(r.openCount, 'mistake')} (${plural(r.openMarks, 'mark')})`);
  if (r.spots.length) parts.push(`biggest weak spots: ${r.spots.map(w => `${spotLabel(w)} -${w.marksLost}`).join(', ')}`);
  return `${r.subj.name}: ${parts.join('; ')}.`;
}

/** The whole week as plain text, for sharing, copying or Claude. */
export function weekText(w = weekSummary()) {
  const t = w.totals;
  const quiet = w.rows.filter(r => !r.active);
  return [
    `Study Hub: my week (${fmtDate(w.from)} to ${fmtDate(w.to)})`,
    `Overall: ${plural(t.logged, 'mistake')} logged (${plural(t.lost, 'mark')} lost), ${t.mastered} mastered, ${plural(t.tests, 'test')}, ${plural(t.focus, 'focus topic')} done.`,
    '',
    ...w.rows.filter(r => r.active).map(rowText),
    ...(quiet.length ? ['', `Nothing logged this week: ${quiet.map(r => r.subj.name).join(', ')}.`] : []),
  ].join('\n');
}
