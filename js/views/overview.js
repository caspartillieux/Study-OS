/**
 * overview.js — the subject's home screen.
 * Phase 1: headline numbers, retests due, and the list of tests.
 * (The score-trend chart arrives in Phase 2.)
 */
import { fmtDate, isDue, todayISO } from '../model.js';
import { testsFor, mistakesFor, state } from '../store.js';
import { esc } from '../ui.js';
import { openTestForm } from './forms.js';

export function renderOverview(root, subj) {
  const tests = testsFor(subj.id);
  const ms = mistakesFor(subj.id);
  const today = todayISO();
  const open = ms.filter(m => m.status === 'open').length;
  const retesting = ms.filter(m => m.status === 'retesting').length;
  const mastered = ms.filter(m => m.status === 'mastered').length;
  const due = ms.filter(m => isDue(m, today)).length;
  const last = tests[tests.length - 1];
  const pct = t => (t.score != null && t.maxScore) ? Math.round(100 * t.score / t.maxScore) : null;

  root.innerHTML = `
    <section class="stats">
      <div class="stat"><span class="stat-label">${esc(subj.baseline?.label || 'Baseline')}</span>
        <span class="stat-value">${esc(subj.baseline?.value || '—')}</span>
        ${subj.target?.value ? `<span class="stat-sub">Target ${esc(subj.target.value)}</span>` : ''}</div>
      <div class="stat"><span class="stat-label">Latest test</span>
        <span class="stat-value">${last ? esc(last.score ?? '—') + (last.maxScore ? `<small>/${esc(last.maxScore)}</small>` : '') : '—'}</span>
        <span class="stat-sub">${last ? esc(last.name) : 'No tests yet'}</span></div>
      <div class="stat"><span class="stat-label">Mistakes</span>
        <span class="stat-value">${open + retesting}<small> open</small></span>
        <span class="stat-sub">${mastered} mastered</span></div>
      <div class="stat ${due ? 'accent' : ''}"><span class="stat-label">Retests due today</span>
        <span class="stat-value">${due}</span>
        <span class="stat-sub">${due ? 'Quiz arrives in Phase 2' : 'All caught up'}</span></div>
    </section>

    <section class="card">
      <div class="card-head"><h3>Tests</h3><button class="btn primary" data-add-test>+ Add test</button></div>
      ${tests.length ? `<div class="list">${tests.slice().reverse().map(t => {
        const n = ms.filter(m => m.testId === t.id);
        const lost = n.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
        return `<button class="row-card" data-test="${esc(t.id)}">
          <div class="row-main">
            <div class="row-title">${esc(t.name)}</div>
            <div class="row-sub">${esc(fmtDate(t.date))} · ${n.length} mistake${n.length === 1 ? '' : 's'} logged${lost ? ` · ${lost} marks lost` : ''}</div>
            ${t.sections ? `<div class="row-sub">Math ${esc(t.sections.math ?? '—')} · R&amp;W ${esc(t.sections.rw ?? '—')}</div>` : ''}
          </div>
          <div class="row-marks"><span class="big">${esc(t.score ?? '—')}${t.maxScore ? `<small>/${esc(t.maxScore)}</small>` : ''}</span>
            <span class="muted">${t.grade ? `Grade ${esc(t.grade)}` : pct(t) != null ? pct(t) + '%' : ''}</span></div>
        </button>`;
      }).join('')}</div>`
      : `<div class="empty"><p>No ${esc(subj.short)} tests yet.</p><p class="muted">Add a test, then log the questions you dropped marks on.</p></div>`}
    </section>`;

  root.querySelector('[data-add-test]').addEventListener('click', () => openTestForm(subj.id));
  root.querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () =>
    openTestForm(subj.id, state.tests.find(t => t.id === b.dataset.test))));
}
