/**
 * retest.js — spaced retests.
 *
 *  renderRetestCard(): the "Retest" card on the subject page (what's due,
 *  the next 7 days, open vs mastered).
 *  openQuiz(): a full-screen quiz. Question (and photo) first; tap
 *  "Show answer" to reveal the correct reasoning, then "Got it" / "Missed".
 *
 * Spacing (model.applyRetest): 3 → 7 days, mastered after 2 correct in a row
 * (with a final check 21 days later); a miss resets to 3 days.
 */
import { errorTypeById } from '../config.js?v=202612111930';
import { applyRetest, isDue, todayISO, addDays, fmtDate, daysBetween } from '../model.js?v=202612111930';
import { mistakesFor, testById, save, state } from '../store.js?v=202612111930';
import { statusCounts } from '../analysis.js?v=202612111930';
import { stackBar } from '../charts.js?v=202612111930';
import { esc, toast, openSheet, closeSheet } from '../ui.js?v=202612111930';
import { thumbRow } from './photostrip.js?v=202612111930';

const dueList = sid => {
  const today = todayISO();
  return mistakesFor(sid).filter(m => isDue(m, today))
    // oldest-due first, then biggest mark losses
    .sort((a, b) => a.nextRetest.localeCompare(b.nextRetest) || (b.marksLost || 0) - (a.marksLost || 0));
};

/* ---------- Card on the subject page ---------- */
export function renderRetestCard(el, subj) {
  const due = dueList(subj.id);
  const today = todayISO();
  const upcoming = mistakesFor(subj.id)
    .filter(m => m.nextRetest && m.nextRetest > today && daysBetween(today, m.nextRetest) <= 7)
    .sort((a, b) => a.nextRetest.localeCompare(b.nextRetest));
  const byDay = {};
  upcoming.forEach(m => { (byDay[m.nextRetest] ||= []).push(m); });
  const sc = statusCounts(subj.id);

  el.innerHTML = `
    <div class="retest-top">
      <div><span class="hero-num">${due.length}</span><span class="muted"> due today</span></div>
      <button class="btn primary" data-start ${due.length ? '' : 'disabled'}>${due.length ? 'Start retest' : 'All caught up'}</button>
    </div>
    ${upcoming.length ? `<div class="upcoming">${Object.entries(byDay).slice(0, 4).map(([d, ms]) =>
      `<div class="up-row"><span class="up-day">${daysBetween(today, d) === 1 ? 'Tomorrow' : esc(fmtDate(d).replace(/ \d{4}$/, ''))}</span>
       <span class="muted">${ms.length} · ${esc(ms.slice(0, 2).map(m => m.subtopic || m.topic).join(', '))}${ms.length > 2 ? '…' : ''}</span></div>`).join('')}</div>`
      : '<p class="muted small">Nothing else due this week. New mistakes come up 3 days after you log them.</p>'}
    <div class="status-mini">${stackBar([
      { label: 'Open', value: sc.open, colour: '#d1d1d6' },
      { label: 'Retesting', value: sc.retesting, colour: 'var(--accent)' },
      { label: 'Mastered', value: sc.mastered, colour: 'var(--ok)' },
    ])}</div>
    <details class="howto"><summary>How spacing works</summary>
      <p>3 days after logging → <b>Got it</b> → 7 days → <b>Got it</b> again = <b>mastered</b>, with one last check after 21 days. <b>Missed</b> at any point → back to 3 days.</p>
    </details>`;
  el.querySelector('[data-start]').addEventListener('click', () => openQuiz(subj));
}

/* ---------- Full-screen quiz ---------- */
export function openQuiz(subj) {
  const s = { queue: dueList(subj.id).map(m => m.id), i: 0, revealed: false, results: [] };
  if (!s.queue.length) return toast('Nothing due');
  const dlg = openSheet({ title: `${subj.short} retest`, body: '<div data-quiz class="quiz"></div>', wide: true });
  dlg.classList.add('full');
  const root = dlg.querySelector('[data-quiz]');

  const draw = () => {
    if (s.i >= s.queue.length) return drawDone();
    const m = state.mistakes.find(x => x.id === s.queue[s.i]);
    if (!m) { s.i++; return draw(); } // deleted meanwhile
    const t = testById(m.testId);
    const et = errorTypeById(m.errorType);
    const n = s.queue.length;
    const photos = thumbRow(m.id, { big: true });
    const prompt = m.prompt || (photos ? '' : `Recall ${m.questionNumber ? `question ${m.questionNumber}` : 'this question'}${t ? ` from ${t.name}` : ''}. What does a full-mark answer need?`);

    root.innerHTML = `
      <div class="quiz-top">
        <div class="progress" aria-label="Card ${s.i + 1} of ${n}"><span style="width:${(100 * s.i) / n}%"></span></div>
        <span class="muted">${s.i + 1} / ${n}</span>
      </div>
      <div class="quiz-card">
        <div class="quiz-meta">
          <span class="chip">${esc(m.subtopic || m.topic || 'No topic')}</span>
          ${m.difficulty ? `<span class="chip">${esc(m.difficulty)}</span>` : ''}
          ${m.status === 'mastered' ? '<span class="chip ok">Mastery check</span>' : ''}
          <span class="muted small">${esc(t ? t.name : '')}${m.questionNumber ? ` · ${/^\d/.test(m.questionNumber) ? 'Q' : ''}${esc(m.questionNumber)}` : ''} · ${esc(m.marksAvailable)} mark${m.marksAvailable == 1 ? '' : 's'}</span>
        </div>
        ${prompt ? `<p class="quiz-prompt">${esc(prompt)}</p>` : ''}
        ${photos}
        ${s.revealed ? `
          <div class="reveal">
            <div><span class="label">Correct reasoning</span><p>${esc(m.correctReasoning || 'No correct reasoning written yet. Edit this mistake to add it.')}</p></div>
            ${m.myReason ? `<div><span class="label">Last time you…</span><p class="muted">${esc(m.myReason)}</p></div>` : ''}
            <div><span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || '')}</span></div>
          </div>
          <div class="quiz-actions">
            <button class="btn big miss" data-r="missed">Missed</button>
            <button class="btn big got" data-r="got">Got it</button>
          </div>`
        : `<button class="btn primary big reveal-btn" data-reveal>Show answer</button>`}
      </div>
      ${s.results.length ? '<div class="center"><button class="btn ghost small" data-undo>Undo last answer</button></div>' : ''}`;

    root.querySelector('[data-reveal]')?.addEventListener('click', () => { s.revealed = true; draw(); });
    root.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', async () => {
      s.results.push({ id: m.id, result: b.dataset.r, before: m });
      s.i++; s.revealed = false;
      await save('mistakes', applyRetest(m, b.dataset.r));
      draw();
    }));
    root.querySelector('[data-undo]')?.addEventListener('click', async () => {
      const last = s.results.pop();
      s.i--; s.revealed = false;
      await save('mistakes', last.before);
      draw(); toast('Undone');
    });
  };

  const drawDone = () => {
    const got = s.results.filter(r => r.result === 'got');
    const missed = s.results.filter(r => r.result === 'missed');
    const mastered = got.filter(r => state.mistakes.find(m => m.id === r.id)?.status === 'mastered' && r.before.status !== 'mastered');
    const name = id => { const m = state.mistakes.find(x => x.id === id); return m ? (m.subtopic || m.topic) : ''; };
    root.innerHTML = `
      <div class="quiz-card done">
        <div><span class="hero-num">${got.length}/${s.results.length}</span><p class="muted">correct this session</p></div>
        <div class="legend center-row">
          <span><i style="background:var(--ok)"></i>Got it <b>${got.length}</b></span>
          <span><i style="background:var(--bad)"></i>Missed <b>${missed.length}</b></span>
          <span><i style="background:var(--accent)"></i>Newly mastered <b>${mastered.length}</b></span>
        </div>
        ${missed.length ? `<p class="muted">Back in 3 days: ${esc(missed.map(r => name(r.id)).join(', '))}.</p>` : ''}
        ${mastered.length ? `<p class="muted">Mastered: ${esc(mastered.map(r => name(r.id)).join(', '))}. Final check on ${esc(fmtDate(addDays(todayISO(), 21)))}.</p>` : ''}
        <button class="btn primary big" data-finish>Done</button>
      </div>`;
    root.querySelector('[data-finish]').addEventListener('click', () => closeSheet(dlg));
  };
  draw();
}
