/**
 * weakspots.js — where the marks are going.
 *  1. Knowledge vs technique split (stacked bar)
 *  2. Marks lost by error type (bars, coloured by group)
 *  3. Heatmap: sub-topics ranked by marks lost × error type
 * Tap a heatmap row to see its mistakes and jump to its practice.
 */
import { ERROR_TYPES } from '../config.js?v=202612111930';
import { weakSpots, errorBreakdown } from '../analysis.js?v=202612111930';
import { stackBar, hBars, heatColour, heatInk, GROUP_COLOUR } from '../charts.js?v=202612111930';
import { esc, openSheet, closeSheet, segmented } from '../ui.js?v=202612111930';
import { fmtDate } from '../model.js?v=202612111930';
import { testById, state } from '../store.js?v=202612111930';
import { openMistakeForm } from './forms.js?v=202612111930';

const SHORT = { knowledge_gap: 'Know.', misread: 'Misread', command_term: 'Cmd term', careless: 'Careless', time_pressure: 'Time', exam_technique: 'Technique', guessed_correct: 'Guessed' };
const scope = {}; // per subject: 'open' | 'all'

export function renderWeakSpots(root, subj) {
  const mode = scope[subj.id] ||= 'open';
  const includeMastered = mode === 'all';
  const spots = weakSpots(subj.id, { includeMastered });
  const eb = errorBreakdown(subj.id, { includeMastered });
  const max = Math.max(1, ...spots.flatMap(w => Object.values(w.byError)));
  const labelTopic = subj.kind === 'sat' ? 'Skill' : 'Sub-topic';

  root.innerHTML = `
    <div class="card-head">
      <p class="muted" style="margin:0">Ranked by marks lost${includeMastered ? ', all time' : ' on mistakes not yet mastered'}.</p>
      ${segmented('scope', [{ value: 'open', label: 'Not mastered' }, { value: 'all', label: 'All time' }], mode)}
    </div>

    ${spots.length ? `
    <div class="two-col">
      <section class="card">
        <h3>Knowledge vs technique</h3>
        ${stackBar([
          { label: 'Knowledge', value: eb.knowledge, colour: GROUP_COLOUR.knowledge },
          { label: 'Technique', value: eb.technique, colour: GROUP_COLOUR.technique },
        ], { unit: ' marks' })}
        <p class="muted small">${eb.knowledge === eb.technique ? 'Marks are lost <b>evenly</b> on content and technique. Work on both.' : eb.knowledge > eb.technique
          ? 'Most marks go on <b>not knowing the content</b>. Prioritise re-learning the top sub-topics below.'
          : 'Most marks go on <b>exam technique</b>. Drill command terms, reading the question and timing.'}</p>
      </section>
      <section class="card">
        <h3>Marks lost by error type</h3>
        ${hBars(eb.rows.filter(r => r.marks).sort((a, b) => b.marks - a.marks).map(r => ({ label: r.label, value: r.marks, colour: GROUP_COLOUR[r.group], sub: `${r.count}×` })))}
        <div class="legend"><span><i style="background:${GROUP_COLOUR.knowledge}"></i>Knowledge</span><span><i style="background:${GROUP_COLOUR.technique}"></i>Technique</span></div>
      </section>
    </div>

    <section class="card">
      <h3>Weak-spot heatmap</h3>
      <p class="muted small">Each cell = marks lost on that ${labelTopic.toLowerCase()} with that error type. Darker = more marks. Tap a row for details.</p>
      <div class="scroll">
        <table class="heat">
          <thead><tr><th class="sticky">${labelTopic}</th>${ERROR_TYPES.map(e => `<th title="${esc(e.label)}"><span>${esc(SHORT[e.id])}</span></th>`).join('')}<th>Total</th></tr></thead>
          <tbody>${spots.map((w, i) => `
            <tr data-key="${esc(w.key)}" tabindex="0">
              <th class="sticky"><div class="hrow"><span class="rank">${i + 1}</span><span><b>${esc(w.subtopic || w.topic + ' (general)')}</b><small>${esc(w.topic)} · ${w.count} mistake${w.count === 1 ? '' : 's'}</small></span></div></th>
              ${ERROR_TYPES.map(e => { const v = w.byError[e.id] || 0;
                return `<td style="background:${heatColour(v, max)};color:${heatInk(v, max)}">${v || ''}</td>`; }).join('')}
              <td class="total">${w.marksLost}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="heat-key"><span class="muted small">Fewer</span>${[1, 2, 3, 4, 5, 6].map(i => `<i style="background:${heatColour(i, 6)}"></i>`).join('')}<span class="muted small">More marks lost</span></div>
    </section>`
    : `<div class="card empty"><p>${includeMastered ? 'No mistakes logged yet.' : 'Nothing open: every logged mistake is mastered.'}</p>
        <p class="muted">Weak spots appear once you log mistakes with a topic.</p></div>`}`;

  root.querySelector('[data-seg="scope"]').addEventListener('click', e => {
    const b = e.target.closest('[data-value]'); if (!b) return;
    scope[subj.id] = b.dataset.value; renderWeakSpots(root, subj);
  });
  root.querySelectorAll('tr[data-key]').forEach(tr => {
    const open = () => showSpot(subj, spots.find(w => w.key === tr.dataset.key));
    tr.addEventListener('click', open);
    tr.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
  });
}

/** Sheet listing the mistakes behind one weak spot. */
function showSpot(subj, w) {
  if (!w) return;
  const nPractice = state.practiceItems.filter(p => p.subject === subj.id && p.subtopic === w.subtopic && p.topic === w.topic).length;
  openSheet({
    title: w.subtopic || w.topic,
    body: `<p class="muted">${esc(w.topic)} · ${w.marksLost} marks lost across ${w.count} mistake${w.count === 1 ? '' : 's'}</p>
      <div class="list">${w.mistakes.map(m => {
        const t = testById(m.testId);
        return `<button class="row-card" data-id="${esc(m.id)}"><div class="row-main">
          <div class="row-title">${m.questionNumber ? `Q${esc(m.questionNumber)} · ` : ''}${esc(t ? t.name : 'No test')}</div>
          <div class="row-sub">${esc(ERROR_TYPES.find(e => e.id === m.errorType)?.label || '')} · ${esc(m.status)}${t ? ` · ${esc(fmtDate(t.date))}` : ''}</div>
          ${m.prompt ? `<div class="row-text">${esc(m.prompt)}</div>` : ''}</div>
          <div class="row-marks"><span class="big">−${esc(m.marksLost)}</span></div></button>`;
      }).join('')}</div>
      <div class="actions"><button class="btn primary" data-close data-goto="practice">Go to practice (${nPractice})</button></div>`,
    onMount: dlg => dlg.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => {
      closeSheet(dlg);
      openMistakeForm(subj.id, state.mistakes.find(m => m.id === b.dataset.id));
    })),
  });
}
