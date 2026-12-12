/**
 * weakspots.js — "Weak spots & mistakes": one section that shows where the
 * marks are going and, underneath, the mistakes themselves.
 *  1. Knowledge vs technique split, and marks lost by error type
 *  2. Heatmap: sub-topics ranked by marks lost × error type (open mistakes)
 *     Tap a row to filter the mistake list below to that sub-topic.
 *  3. The searchable, filterable mistake list (log.js)
 */
import { ERROR_TYPES } from '../config.js?v=202612121845';
import { weakSpots, errorBreakdown } from '../analysis.js?v=202612121845';
import { stackBar, hBars, heatColour, heatInk, GROUP_COLOUR } from '../charts.js?v=202612121845';
import { esc } from '../ui.js?v=202612121845';
import { renderLog, filterToSpot } from './log.js?v=202612121845';

const SHORT = { knowledge_gap: 'Know.', misread: 'Misread', command_term: 'Cmd term', careless: 'Careless', time_pressure: 'Time', exam_technique: 'Technique', guessed_correct: 'Guessed' };

export function renderWeakSpots(root, subj) {
  const spots = weakSpots(subj.id);
  const eb = errorBreakdown(subj.id, { includeMastered: false });
  const max = Math.max(1, ...spots.flatMap(w => Object.values(w.byError)));
  const labelTopic = subj.kind === 'sat' ? 'Skill' : 'Sub-topic';

  root.innerHTML = `
    ${spots.length ? `
    <div class="two-col">
      <section class="card">
        <h3>Knowledge vs technique</h3>
        ${stackBar([
          { label: 'Knowledge', value: eb.knowledge, colour: GROUP_COLOUR.knowledge },
          { label: 'Technique', value: eb.technique, colour: GROUP_COLOUR.technique },
        ], { unit: ' marks' })}
        <p class="muted small">${eb.knowledge === eb.technique ? 'Marks are lost <b>evenly</b> on content and technique. Work on both.' : eb.knowledge > eb.technique
          ? `Most marks go on <b>not knowing the content</b>. Prioritise re-learning the top ${subj.kind === 'sat' ? 'skills' : 'sub-topics'} below.`
          : subj.kind === 'sat'
            ? 'Most marks go on <b>technique</b>. Practise reading each question closely, checking your work and pacing.'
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
      <p class="muted small">Marks lost on mistakes you haven't mastered yet, by ${labelTopic.toLowerCase()} and error type. Darker = more marks. Tap a row to see its mistakes below.</p>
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
    </section>` : ''}

    <section class="card" id="mistakes" data-log></section>`;

  const logEl = root.querySelector('[data-log]');
  renderLog(logEl, subj);

  root.querySelectorAll('tr[data-key]').forEach(tr => {
    const go = () => {
      const w = spots.find(s => s.key === tr.dataset.key); if (!w) return;
      filterToSpot(subj, w);
      renderLog(logEl, subj);
      logEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
