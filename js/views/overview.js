/**
 * overview.js — the subject's home screen:
 * headline tiles, score trend chart, open vs mastered, retests due,
 * top weak spots, and the list of tests.
 */
import { fmtDate, isDue, todayISO } from '../model.js';
import { testsFor, mistakesFor, state } from '../store.js';
import { scoreSeries, statusCounts, weakSpots } from '../analysis.js';
import { lineChart, stackBar } from '../charts.js';
import { esc } from '../ui.js';
import { openTestForm } from './forms.js';

export function renderOverview(root, subj) {
  const tests = testsFor(subj.id);
  const ms = mistakesFor(subj.id);
  const today = todayISO();
  const sc = statusCounts(subj.id);
  const due = ms.filter(m => isDue(m, today)).length;
  const last = tests[tests.length - 1];
  const pct = t => (t.score != null && t.maxScore) ? Math.round(100 * t.score / t.maxScore) : null;
  const series = scoreSeries(subj);
  const top = weakSpots(subj.id).slice(0, 3);
  const isSat = subj.kind === 'sat';

  root.innerHTML = `
    <section class="stats">
      <div class="stat"><span class="stat-label">${esc(subj.baseline?.label || 'Baseline')}</span>
        <span class="stat-value">${esc(subj.baseline?.value?.split(' ')[0] || '—')}</span>
        <span class="stat-sub">${esc([subj.baseline?.value?.split(' ').slice(1).join(' ').replace(/[()]/g, ''), subj.target?.value && `Target ${subj.target.value}`].filter(Boolean).join(' · '))}</span></div>
      <div class="stat"><span class="stat-label">Latest test</span>
        <span class="stat-value">${last ? esc(last.score ?? '—') + (last.maxScore && !isSat ? `<small>/${esc(last.maxScore)}</small>` : '') : '—'}</span>
        <span class="stat-sub">${last ? esc(last.name) : 'No tests yet'}</span></div>
      <div class="stat"><span class="stat-label">Open mistakes</span>
        <span class="stat-value">${sc.open + sc.retesting}</span>
        <span class="stat-sub">${sc.mastered} mastered</span></div>
      <a class="stat ${due ? 'accent' : ''}" href="#/${subj.id}/retest"><span class="stat-label">Retests due today</span>
        <span class="stat-value">${due}</span>
        <span class="stat-sub">${due ? 'Tap to start →' : 'All caught up'}</span></a>
    </section>

    <div class="two-col wide-left">
      <section class="card">
        <div class="card-head"><h3>${isSat ? 'Total score' : 'Score %'} over time</h3><span class="muted small">Tap the chart for details</span></div>
        ${series.length ? '<div class="fig" id="trend"></div>'
          : `<div class="empty"><p class="muted">Add tests with a score to see your trend.</p></div>`}
      </section>
      <section class="card">
        <h3>Open vs mastered</h3>
        ${stackBar([
          { label: 'Open', value: sc.open, colour: '#c7c7cc' },
          { label: 'Retesting', value: sc.retesting, colour: 'var(--accent)' },
          { label: 'Mastered', value: sc.mastered, colour: 'var(--ok)' },
        ])}
        <h3 class="mt">Top weak spots</h3>
        ${top.length ? `<ol class="top3">${top.map(w => `<li><span>${esc(w.subtopic || w.topic)}</span><b>−${w.marksLost}</b></li>`).join('')}</ol>
          <a class="btn small" href="#/${subj.id}/weak">See all weak spots →</a>` : '<p class="muted small">None yet.</p>'}
      </section>
    </div>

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
            <span class="muted">${t.grade ? `Grade ${esc(t.grade)}` : pct(t) != null && !isSat ? pct(t) + '%' : ''}</span></div>
        </button>`;
      }).join('')}</div>`
      : `<div class="empty"><p>No ${esc(subj.short)} tests yet.</p><p class="muted">Add a test, then log the questions you dropped marks on.</p></div>`}
    </section>`;

  if (series.length) {
    const ys = series.map(p => p.y);
    const target = isSat ? Number(subj.target?.value) || null : null;
    // SAT: zoom to the useful band (never below 400). IB: always 0–100%.
    const yMin = isSat ? Math.max(400, Math.floor((Math.min(...ys) - 60) / 100) * 100) : 0;
    const yMax = isSat ? 1600 : 100;
    lineChart(root.querySelector('#trend'), series, {
      yMin, yMax, unit: isSat ? '' : '%',
      target: target ? { y: target, label: `Target ${target}` } : null,
      fmtTip: p => `<b>${esc(p.test.name)}</b><br>${esc(fmtDate(p.date))}<br>${isSat
        ? `${esc(p.test.score)}${p.test.sections ? ` · Math ${esc(p.test.sections.math ?? '—')} · R&amp;W ${esc(p.test.sections.rw ?? '—')}` : ''}`
        : `${esc(p.test.score)}/${esc(p.test.maxScore)} · ${p.y}%${p.test.grade ? ` · Grade ${esc(p.test.grade)}` : ''}`}`,
    });
  }

  root.querySelector('[data-add-test]').addEventListener('click', () => openTestForm(subj.id));
  root.querySelectorAll('[data-test]').forEach(b => b.addEventListener('click', () =>
    openTestForm(subj.id, state.tests.find(t => t.id === b.dataset.test))));
}
