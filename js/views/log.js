/**
 * log.js — the mistake list (part of "Weak spots & mistakes"): search,
 * filters, and a tappable list. Tapping a heatmap row filters it to one
 * sub-topic. Filter choices are remembered per subject while the app is open.
 */
import { ERROR_TYPES, STATUSES, errorTypeById, hasFeature, nounFor } from '../config.js?v=202612131730';
import { fmtDate } from '../model.js?v=202612131730';
import { mistakesFor, testsFor, testById, topicsFor, state } from '../store.js?v=202612131730';
import { esc, select } from '../ui.js?v=202612131730';
import { openMistakeForm } from './forms.js?v=202612131730';

const filters = {}; // per subject: { q, status, errorType, topic, testId, source, spot }
const blank = () => ({ q: '', status: '', errorType: '', topic: '', testId: '', source: '', spot: null });

/** SAT mistakes say where they came from; older ones may still link to a test. */
const sourceOf = m => m.source || testById(m.testId)?.name || '';

/** Show only one weak spot's mistakes (from the heatmap). */
export function filterToSpot(subj, w) {
  filters[subj.id] = { ...blank(), spot: { topic: w.topic, subtopic: w.subtopic, label: w.subtopic || `${w.topic} (general)` } };
}

export function renderLog(root, subj) {
  const f = filters[subj.id] ||= blank();
  const tests = testsFor(subj.id).slice().reverse();
  const topics = topicsFor(subj.id).tree.map(t => t.topic);
  const useSource = !hasFeature(subj, 'tests');
  const sources = [...new Set(mistakesFor(subj.id).map(sourceOf).filter(Boolean))].sort();

  root.innerHTML = `
    <div class="card-head"><h3>Mistakes</h3><button class="btn" data-add>Log mistake</button></div>
    ${f.spot ? `<div class="spot-filter"><span>Showing <b>${esc(f.spot.label)}</b></span><button class="btn small ghost" data-clear-spot>Show all ✕</button></div>` : ''}
    <div class="toolbar">
      <input type="search" class="search" name="q" placeholder="Search question, topic, reasoning…" value="${esc(f.q)}" autocomplete="off">
    </div>
    <div class="filters">
      ${select('status', [{ value: '', label: 'All statuses' }, ...STATUSES.map(s => ({ value: s.id, label: s.label }))], f.status)}
      ${select('errorType', [{ value: '', label: 'All error types' }, ...ERROR_TYPES.map(e => ({ value: e.id, label: e.label }))], f.errorType)}
      ${select('topic', [{ value: '', label: subj.kind === 'sat' ? 'All domains' : 'All topics' }, ...topics], f.topic)}
      ${useSource
        ? select('source', [{ value: '', label: 'All sources' }, ...sources], f.source)
        : select('testId', [{ value: '', label: `All ${nounFor(subj).many}` }, ...tests.map(t => ({ value: t.id, label: t.name }))], f.testId)}
    </div>
    <p class="count" id="log-count"></p>
    <div class="list" id="log-list"></div>`;

  const draw = () => {
    const rows = filtered(subj.id, f);
    root.querySelector('#log-count').textContent =
      `${rows.length} mistake${rows.length === 1 ? '' : 's'} · ${rows.reduce((a, m) => a + (Number(m.marksLost) || 0), 0)} marks lost`;
    root.querySelector('#log-list').innerHTML = rows.length
      ? rows.map(m => card(m, subj)).join('')
      : `<div class="empty"><p>${mistakesFor(subj.id).length ? 'No mistakes match these filters.' : `No ${esc(subj.short)} mistakes yet.`}</p>
          <p class="muted">Tap <b>Log mistake</b>, or paste JSON from Claude in Settings.</p></div>`;
  };

  root.querySelector('.search').addEventListener('input', e => { f.q = e.target.value; draw(); });
  root.querySelector('.filters').addEventListener('change', e => { f[e.target.name] = e.target.value; draw(); });
  root.querySelector('[data-clear-spot]')?.addEventListener('click', () => { f.spot = null; renderLog(root, subj); });
  root.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id, null,
    useSource ? (f.source ? { source: f.source } : {}) : (f.testId ? { testId: f.testId } : {})));
  root.querySelector('#log-list').addEventListener('click', e => {
    const c = e.target.closest('[data-id]');
    if (c) openMistakeForm(subj.id, state.mistakes.find(m => m.id === c.dataset.id));
  });
  draw();
}

function filtered(sid, f) {
  const q = f.q.trim().toLowerCase();
  const statusOf = m => (m.status === 'mastered' ? 'mastered' : 'open');
  return mistakesFor(sid)
    .filter(m => !f.spot || (m.topic === f.spot.topic && m.subtopic === f.spot.subtopic && statusOf(m) === 'open'))
    .filter(m => !f.status || statusOf(m) === f.status)
    .filter(m => !f.errorType || m.errorType === f.errorType)
    .filter(m => !f.topic || m.topic === f.topic)
    .filter(m => !f.testId || m.testId === f.testId)
    .filter(m => !f.source || sourceOf(m) === f.source)
    .filter(m => !q || [m.questionNumber, m.topic, m.subtopic, m.prompt, m.myReason, m.correctReasoning, m.questionType, m.source, testById(m.testId)?.name]
      .join(' ').toLowerCase().includes(q))
    .sort((a, b) => (testById(b.testId)?.date || b.createdAt).localeCompare(testById(a.testId)?.date || a.createdAt)
      || String(a.questionNumber).localeCompare(String(b.questionNumber), undefined, { numeric: true }));
}

function card(m, subj) {
  const t = testById(m.testId);
  const et = errorTypeById(m.errorType);
  const where = hasFeature(subj, 'tests')
    ? (t ? `${t.name} · ${fmtDate(t.date)}` : `No ${nounFor(subj).one}`)
    : (sourceOf(m) || 'No source');
  return `<button class="row-card" data-id="${esc(m.id)}">
    <div class="row-main">
      <div class="row-title">${m.questionNumber ? `<b>${/^\d/.test(m.questionNumber) ? 'Q' : ''}${esc(m.questionNumber)}</b> · ` : ''}${esc(m.subtopic || m.topic || 'No topic')}</div>
      <div class="row-sub">${esc(where)}${m.difficulty ? ` · ${esc(m.difficulty)}` : ''}</div>
      ${m.prompt ? `<div class="row-text">${esc(m.prompt)}</div>` : ''}
      <div class="chips">
        <span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || m.errorType)}</span>
        ${m.status === 'mastered' ? '<span class="chip status-mastered">Mastered</span>' : ''}
        ${!String(m.correctReasoning || '').trim() ? '<span class="chip warn">Needs reasoning</span>' : ''}
      </div>
    </div>
    <div class="row-marks"><span class="big">−${esc(m.marksLost ?? '?')}</span><span class="muted">of ${esc(m.marksAvailable ?? '?')}</span></div>
  </button>`;
}
