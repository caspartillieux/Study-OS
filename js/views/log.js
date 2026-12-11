/**
 * log.js — the Mistake log: search, filters, and a tappable list.
 * Filter choices are remembered per subject while the app is open.
 */
import { ERROR_TYPES, STATUSES, errorTypeById } from '../config.js?v=202612111930';
import { fmtDate, todayISO, isDue } from '../model.js?v=202612111930';
import { mistakesFor, testsFor, testById, topicsFor, state } from '../store.js?v=202612111930';
import { esc, select } from '../ui.js?v=202612111930';
import { openMistakeForm } from './forms.js?v=202612111930';

const filters = {}; // per subject: { q, status, errorType, topic, testId }

export function renderLog(root, subj) {
  const f = filters[subj.id] ||= { q: '', status: '', errorType: '', topic: '', testId: '' };
  const tests = testsFor(subj.id).slice().reverse();
  const topics = topicsFor(subj.id).tree.map(t => t.topic);

  root.innerHTML = `
    <div class="toolbar">
      <input type="search" class="search" name="q" placeholder="Search question, topic, reasoning…" value="${esc(f.q)}" autocomplete="off">
      <button class="btn primary" data-add>+ Log mistake</button>
    </div>
    <div class="filters">
      ${select('status', [{ value: '', label: 'All statuses' }, { value: 'due', label: 'Due for retest' }, ...STATUSES.map(s => ({ value: s.id, label: s.label }))], f.status)}
      ${select('errorType', [{ value: '', label: 'All error types' }, ...ERROR_TYPES.map(e => ({ value: e.id, label: e.label }))], f.errorType)}
      ${select('topic', [{ value: '', label: subj.kind === 'sat' ? 'All domains' : 'All topics' }, ...topics], f.topic)}
      ${select('testId', [{ value: '', label: 'All tests' }, ...tests.map(t => ({ value: t.id, label: t.name }))], f.testId)}
    </div>
    <p class="count" id="log-count"></p>
    <div class="list" id="log-list"></div>`;

  const draw = () => {
    const rows = filtered(subj.id, f);
    root.querySelector('#log-count').textContent =
      `${rows.length} mistake${rows.length === 1 ? '' : 's'} · ${rows.reduce((a, m) => a + (Number(m.marksLost) || 0), 0)} marks lost`;
    root.querySelector('#log-list').innerHTML = rows.length
      ? rows.map(card).join('')
      : `<div class="empty"><p>${mistakesFor(subj.id).length ? 'No mistakes match these filters.' : `No ${esc(subj.short)} mistakes yet.`}</p>
          <p class="muted">Tap <b>+ Log mistake</b>, or paste JSON from Claude in Settings → Import.</p></div>`;
  };

  root.querySelector('.search').addEventListener('input', e => { f.q = e.target.value; draw(); });
  root.querySelector('.filters').addEventListener('change', e => { f[e.target.name] = e.target.value; draw(); });
  root.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id, null, f.testId ? { testId: f.testId } : {}));
  root.querySelector('#log-list').addEventListener('click', e => {
    const c = e.target.closest('[data-id]');
    if (c) openMistakeForm(subj.id, state.mistakes.find(m => m.id === c.dataset.id));
  });
  draw();
}

function filtered(sid, f) {
  const q = f.q.trim().toLowerCase();
  const today = todayISO();
  return mistakesFor(sid)
    .filter(m => !f.status || (f.status === 'due' ? isDue(m, today) : m.status === f.status))
    .filter(m => !f.errorType || m.errorType === f.errorType)
    .filter(m => !f.topic || m.topic === f.topic)
    .filter(m => !f.testId || m.testId === f.testId)
    .filter(m => !q || [m.questionNumber, m.topic, m.subtopic, m.prompt, m.myReason, m.correctReasoning, m.questionType, testById(m.testId)?.name]
      .join(' ').toLowerCase().includes(q))
    .sort((a, b) => (testById(b.testId)?.date || b.createdAt).localeCompare(testById(a.testId)?.date || a.createdAt)
      || String(a.questionNumber).localeCompare(String(b.questionNumber), undefined, { numeric: true }));
}

function card(m) {
  const t = testById(m.testId);
  const et = errorTypeById(m.errorType);
  const due = isDue(m);
  return `<button class="row-card" data-id="${esc(m.id)}">
    <div class="row-main">
      <div class="row-title">${m.questionNumber ? `<b>${/^\d/.test(m.questionNumber) ? 'Q' : ''}${esc(m.questionNumber)}</b> · ` : ''}${esc(m.subtopic || m.topic || 'No topic')}</div>
      <div class="row-sub">${esc(t ? `${t.name} · ${fmtDate(t.date)}` : 'No test')}${m.difficulty ? ` · ${esc(m.difficulty)}` : ''}</div>
      ${m.prompt ? `<div class="row-text">${esc(m.prompt)}</div>` : ''}
      <div class="chips">
        <span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || m.errorType)}</span>
        <span class="chip status-${esc(m.status)}">${esc(m.status)}</span>
        ${due && m.status !== 'mastered' ? '<span class="chip due">Due</span>' : ''}
        ${due && m.status === 'mastered' ? '<span class="chip due">Mastery check</span>' : ''}
      </div>
    </div>
    <div class="row-marks"><span class="big">−${esc(m.marksLost ?? '?')}</span><span class="muted">of ${esc(m.marksAvailable ?? '?')}</span></div>
  </button>`;
}
