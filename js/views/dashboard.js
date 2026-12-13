/**
 * dashboard.js — everything for one subject on a single scrolling page:
 *
 *   Hero (grade or score → target, key numbers, countdown)
 *   Today's focus          (IB subjects: up to 3 topics, with what exactly to do)
 *   Score trend
 *   Weak spots & mistakes  (breakdown, heatmap, then the mistake list)
 *   Tests                  (with photos)
 *
 * Sections can be switched off per subject in config.js (`features`). The
 * SAT page is just the hero (score and SAT date) and "Mistakes": a box per
 * official domain (satmistakes.js), because practice tests are taken and
 * scored in Bluebook.
 *
 * Each section renders into its own fresh container, so re-rendering after a
 * save never piles up event listeners.
 */
import { hasFeature, nounFor } from '../config.js?v=202612131724';
import { fmtDate } from '../model.js?v=202612131724';
import { testsFor, mistakesFor, state, photosFor, gradesFor } from '../store.js?v=202612131724';
import { scoreSeries, weakSpots } from '../analysis.js?v=202612131724';
import { lineChart } from '../charts.js?v=202612131724';
import { esc } from '../ui.js?v=202612131724';
import { openTestForm, openGradeForm } from './forms.js?v=202612131724';
import { renderToday } from './today.js?v=202612131724';
import { renderWeakSpots } from './weakspots.js?v=202612131724';
import { renderSatMistakes } from './satmistakes.js?v=202612131724';
import { countdownText } from './settings.js?v=202612131724';

const CAMERA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4H9zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function renderDashboard(root, subj) {
  const isSat = subj.kind === 'sat';
  const tests = hasFeature(subj, 'tests');
  const noun = nounFor(subj);
  root.innerHTML = `
    <section class="hero" data-hero></section>
    ${hasFeature(subj, 'today') ? '<section class="card today" data-today></section>' : ''}
    ${tests && hasFeature(subj, 'trend') ? `<section class="card"><div class="card-head"><h3>${isSat ? 'Total score' : 'Score'} over time</h3><span class="muted small">Tap for details</span></div><div data-trend></div></section>` : ''}
    ${isSat
      ? '<h2 class="section-title" id="mistakes">Mistakes</h2><div data-sat class="view sat-mistakes"></div>'
      : '<h2 class="section-title" id="weak">Weak spots &amp; mistakes</h2><div data-weak class="view"></div>'}
    ${tests ? `<h2 class="section-title" id="tests">${esc(cap(noun.many))}</h2>
    <section class="card" data-tests></section>` : ''}`;

  const part = sel => root.querySelector(sel);
  renderHero(part('[data-hero]'), subj);
  if (part('[data-today]')) renderToday(part('[data-today]'), subj);
  if (part('[data-trend]')) renderTrend(part('[data-trend]'), subj);
  if (part('[data-weak]')) renderWeakSpots(part('[data-weak]'), subj);
  if (part('[data-sat]')) renderSatMistakes(part('[data-sat]'), subj);
  if (part('[data-tests]')) renderTests(part('[data-tests]'), subj);
}

/* ---------- Hero ---------- */
function renderHero(el, subj) {
  const isSat = subj.kind === 'sat';
  const ms = mistakesFor(subj.id);
  const openMs = ms.filter(m => m.status !== 'mastered');
  const open = openMs.length;
  const toWin = openMs.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  const g = gradesFor(subj);
  // "1320 (Math 690 · R&W 630)" → big "1320", small "Math 690 · R&W 630"
  const [base, ...rest] = (g.current.trim() || '—').split(/\s+/);
  const examStat = `<div><span>${esc(exam ? exam.label.replace(/ \(.*\)/, '') : 'Exam')}</span><b class="cd">${esc(exam ? countdownText(exam.date).split(' · ')[0] : '—')}</b><em>${exam && exam.date ? esc(fmtDate(exam.date)) : 'Set the date in Settings'}</em></div>`;
  const openStat = `<div><span>Open mistakes</span><b>${open}</b><em>${open ? (isSat ? `${plural(toWin, 'question')} to fix` : `${plural(toWin, 'mark')} to win back`) : 'nothing open'}</em></div>`;

  let stats;
  if (hasFeature(subj, 'tests')) {
    const tests = testsFor(subj.id);
    const last = tests[tests.length - 1];
    stats = `<div><span>Latest</span><b>${last ? esc(last.score ?? '—') + (last.maxScore && !isSat ? `<small>/${esc(last.maxScore)}</small>` : '') : '—'}</b><em>${last ? esc(last.name) : `No ${esc(nounFor(subj).many)} yet`}</em></div>` + openStat + examStat;
  } else if (isSat) {
    stats = examStat; // the SAT page: just the date (mistakes are counted in the boxes below)
  } else {
    const top = weakSpots(subj.id)[0];
    stats = openStat + `<div><span>Weakest ${isSat ? 'skill' : 'topic'}</span><b class="cd name">${top ? esc(top.subtopic || top.topic) : "—"}</b><em>${top ? `${esc(plural(top.count, 'open mistake'))} · ${esc(top.topic)}` : 'Log mistakes to see it'}</em></div>` + examStat;
  }

  el.innerHTML = `
    <div class="hero-main">
      <div class="hero-label"><b>${esc(subj.name)}</b> · ${esc(subj.baseline?.label || 'Current grade')}
        <button class="hero-edit" data-edit-grade aria-label="Edit ${esc(isSat ? 'score' : 'grade')} and target">${g.current ? 'Edit' : `Set ${isSat ? 'score' : 'grade'}`}</button></div>
      ${g.current.trim()
        ? `<div class="hero-big">${esc(base)}${g.target ? `<span class="hero-target">→ ${esc(g.target)}</span>` : ''}</div>`
        : `<div class="hero-big none">No ${isSat ? 'score' : 'grade'} yet${g.target ? `<span class="hero-target">target ${esc(g.target)}</span>` : ''}</div>`}
      <div class="hero-sub">${esc(rest.join(' ').replace(/[()]/g, ''))}</div>
    </div>
    <div class="hero-stats${isSat && !hasFeature(subj, 'tests') ? ' one' : ''}">${stats}</div>`;
  el.querySelector('[data-edit-grade]').addEventListener('click', () => openGradeForm(subj));
}

/* ---------- Score trend ---------- */
function renderTrend(el, subj) {
  const isSat = subj.kind === 'sat';
  const series = scoreSeries(subj);
  if (!series.length) {
    el.innerHTML = `<div class="empty"><p class="muted">Add ${esc(nounFor(subj).many)} with a score to see your trend. Tip: snap a photo of the front page and the score is read for you.</p></div>`;
    return;
  }
  el.innerHTML = '<div class="fig"></div>';
  const ys = series.map(p => p.y);
  const target = isSat ? Number(gradesFor(subj).target) || null : null;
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
  const noun = nounFor(subj);
  const pct = t => (t.score != null && t.maxScore) ? Math.round(100 * t.score / t.maxScore) : null;
  el.innerHTML = `
    <div class="card-head"><span class="muted small">${esc(plural(tests.length, noun.one, noun.many))}</span>
      <div class="btn-row"><button class="btn" data-photo-test>${CAMERA} From photo</button><button class="btn primary" data-add-test>Add ${esc(noun.one)}</button></div></div>
    ${tests.length ? `<div class="list">${tests.slice().reverse().map(t => {
      const n = ms.filter(m => m.testId === t.id);
      const lost = n.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
      const ph = photosFor(t.id).length;
      return `<button class="row-card" data-test="${esc(t.id)}">
        <div class="row-main">
          <div class="row-title">${esc(t.name)}${ph ? ` <span class="photo-count">${CAMERA}${ph}</span>` : ''}</div>
          <div class="row-sub">${esc(fmtDate(t.date))} · ${plural(n.length, 'mistake')} logged${lost ? ` · ${plural(lost, 'mark')} lost` : ''}</div>
          ${t.sections ? `<div class="row-sub">Math ${esc(t.sections.math ?? '—')} · R&amp;W ${esc(t.sections.rw ?? '—')}</div>` : ''}
        </div>
        <div class="row-marks"><span class="big">${esc(t.score ?? '—')}${t.maxScore && !isSat ? `<small>/${esc(t.maxScore)}</small>` : ''}</span>
          <span class="muted">${t.grade ? `Grade ${esc(t.grade)}` : pct(t) != null && !isSat ? pct(t) + '%' : ''}</span></div>
      </button>`;
    }).join('')}</div>`
    : `<div class="empty"><p>No ${esc(subj.short)} ${esc(noun.many)} yet.</p><p class="muted">Add one by hand, or tap <b>From photo</b> and snap the front page.</p></div>`}`;

  el.querySelector('[data-add-test]').addEventListener('click', () => openTestForm(subj.id));
  el.querySelector('[data-photo-test]').addEventListener('click', () => openTestForm(subj.id, null, null, { pickPhoto: true }));
  el.querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () =>
    openTestForm(subj.id, state.tests.find(t => t.id === b.dataset.test))));
}
