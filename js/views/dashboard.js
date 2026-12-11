/**
 * dashboard.js — everything for one subject on a single scrolling page:
 *
 *   Hero (grade/score, target, countdown)
 *   Score trend  |  Retest card
 *   Weak spots   (knowledge vs technique, error types, heatmap)
 *   Practice queue
 *   Tests        (with photos)
 *   Mistake log
 *
 * Each section renders into its own fresh container, so re-rendering after a
 * save never piles up event listeners.
 */
import { fmtDate, isDue, todayISO } from '../model.js?v=202612111930';
import { testsFor, mistakesFor, state, photosFor } from '../store.js?v=202612111930';
import { scoreSeries } from '../analysis.js?v=202612111930';
import { lineChart } from '../charts.js?v=202612111930';
import { esc } from '../ui.js?v=202612111930';
import { openTestForm } from './forms.js?v=202612111930';
import { renderRetestCard } from './retest.js?v=202612111930';
import { renderWeakSpots } from './weakspots.js?v=202612111930';
import { renderPractice } from './practice.js?v=202612111930';
import { renderLog } from './log.js?v=202612111930';
import { countdownText } from './settings.js?v=202612111930';

const CAMERA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4H9zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>';

export function renderDashboard(root, subj) {
  const isSat = subj.kind === 'sat';
  root.innerHTML = `
    <section class="hero" data-hero></section>
    <div class="two-col wide-left">
      <section class="card"><div class="card-head"><h3>${isSat ? 'Total score' : 'Score'} over time</h3><span class="muted small">Tap for details</span></div><div data-trend></div></section>
      <section class="card"><div class="card-head"><h3>Retest</h3></div><div data-retest class="retest"></div></section>
    </div>
    <h2 class="section-title" id="weak">Weak spots</h2>
    <div data-weak class="view"></div>
    <h2 class="section-title" id="practice">Practice</h2>
    <div data-practice></div>
    <h2 class="section-title" id="tests">Tests</h2>
    <section class="card" data-tests></section>
    <h2 class="section-title" id="log">Mistake log</h2>
    <div data-log class="view"></div>`;

  renderHero(root.querySelector('[data-hero]'), subj);
  renderTrend(root.querySelector('[data-trend]'), subj);
  renderRetestCard(root.querySelector('[data-retest]'), subj);
  renderWeakSpots(root.querySelector('[data-weak]'), subj);
  renderPractice(root.querySelector('[data-practice]'), subj);
  renderTests(root.querySelector('[data-tests]'), subj);
  renderLog(root.querySelector('[data-log]'), subj);
}

/* ---------- Hero ---------- */
function renderHero(el, subj) {
  const tests = testsFor(subj.id);
  const last = tests[tests.length - 1];
  const ms = mistakesFor(subj.id);
  const open = ms.filter(m => m.status !== 'mastered').length;
  const due = ms.filter(m => isDue(m, todayISO())).length;
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  const [base, ...rest] = (subj.baseline?.value || '—').split(' ');
  const isSat = subj.kind === 'sat';

  el.innerHTML = `
    <div class="hero-main">
      <div class="hero-label">${esc(subj.baseline?.label || 'Current')}</div>
      <div class="hero-big">${esc(base)}${subj.target?.value ? `<span class="hero-target">→ ${esc(subj.target.value)}</span>` : ''}</div>
      <div class="hero-sub">${esc(rest.join(' ').replace(/[()]/g, ''))}</div>
    </div>
    <div class="hero-stats">
      <div><span>Latest</span><b>${last ? esc(last.score ?? '—') + (last.maxScore && !isSat ? `<small>/${esc(last.maxScore)}</small>` : '') : '—'}</b><em>${last ? esc(last.name) : 'No tests yet'}</em></div>
      <div><span>Open mistakes</span><b>${open}</b><em>${due ? `${due} due today` : 'none due today'}</em></div>
      <div><span>${esc(exam ? exam.label.replace(/ \(.*\)/, '') : 'Exam')}</span><b class="cd">${esc(exam ? countdownText(exam.date).split(' · ')[0] : '—')}</b><em>${exam && exam.date ? esc(fmtDate(exam.date)) : 'Set the date in Settings'}</em></div>
    </div>`;
}

/* ---------- Score trend ---------- */
function renderTrend(el, subj) {
  const isSat = subj.kind === 'sat';
  const series = scoreSeries(subj);
  if (!series.length) {
    el.innerHTML = `<div class="empty"><p class="muted">Add tests with a score to see your trend. Tip: snap a photo of the front page and the score is read for you.</p></div>`;
    return;
  }
  el.innerHTML = '<div class="fig"></div>';
  const ys = series.map(p => p.y);
  const target = isSat ? Number(subj.target?.value) || null : null;
  // SAT: zoom to the useful band (never below 400). IB: always 0–100%.
  const yMin = isSat ? Math.max(400, Math.floor((Math.min(...ys) - 60) / 100) * 100) : 0;
  lineChart(el.querySelector('.fig'), series, {
    yMin, yMax: isSat ? 1600 : 100, unit: isSat ? '' : '%',
    target: target ? { y: target, label: `Target ${target}` } : null,
    fmtTip: p => `<b>${esc(p.test.name)}</b><br>${esc(fmtDate(p.date))}<br>${isSat
      ? `${esc(p.test.score)}${p.test.sections ? ` · Math ${esc(p.test.sections.math ?? '—')} · R&amp;W ${esc(p.test.sections.rw ?? '—')}` : ''}`
      : `${esc(p.test.score)}/${esc(p.test.maxScore)} · ${p.y}%${p.test.grade ? ` · Grade ${esc(p.test.grade)}` : ''}`}`,
  });
}

/* ---------- Tests ---------- */
function renderTests(el, subj) {
  const tests = testsFor(subj.id);
  const ms = mistakesFor(subj.id);
  const isSat = subj.kind === 'sat';
  const pct = t => (t.score != null && t.maxScore) ? Math.round(100 * t.score / t.maxScore) : null;
  el.innerHTML = `
    <div class="card-head"><span class="muted small">${tests.length} test${tests.length === 1 ? '' : 's'}</span>
      <div class="btn-row"><button class="btn" data-photo-test>${CAMERA} From photo</button><button class="btn primary" data-add-test>+ Add test</button></div></div>
    ${tests.length ? `<div class="list">${tests.slice().reverse().map(t => {
      const n = ms.filter(m => m.testId === t.id);
      const lost = n.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
      const ph = photosFor(t.id).length;
      return `<button class="row-card" data-test="${esc(t.id)}">
        <div class="row-main">
          <div class="row-title">${esc(t.name)}${ph ? ` <span class="photo-count">${CAMERA}${ph}</span>` : ''}</div>
          <div class="row-sub">${esc(fmtDate(t.date))} · ${n.length} mistake${n.length === 1 ? '' : 's'} logged${lost ? ` · ${lost} marks lost` : ''}</div>
          ${t.sections ? `<div class="row-sub">Math ${esc(t.sections.math ?? '—')} · R&amp;W ${esc(t.sections.rw ?? '—')}</div>` : ''}
        </div>
        <div class="row-marks"><span class="big">${esc(t.score ?? '—')}${t.maxScore && !isSat ? `<small>/${esc(t.maxScore)}</small>` : ''}</span>
          <span class="muted">${t.grade ? `Grade ${esc(t.grade)}` : pct(t) != null && !isSat ? pct(t) + '%' : ''}</span></div>
      </button>`;
    }).join('')}</div>`
    : `<div class="empty"><p>No ${esc(subj.short)} tests yet.</p><p class="muted">Add one by hand, or tap <b>From photo</b> and snap the front page.</p></div>`}`;

  el.querySelector('[data-add-test]').addEventListener('click', () => openTestForm(subj.id));
  el.querySelector('[data-photo-test]').addEventListener('click', () => openTestForm(subj.id, null, null, { pickPhoto: true }));
  el.querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () =>
    openTestForm(subj.id, state.tests.find(t => t.id === b.dataset.test))));
}
