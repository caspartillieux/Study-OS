/**
 * retest.js — the spaced-retest quiz.
 *
 * Flow: start screen (what's due) → one card at a time: prompt first,
 * tap "Show answer" to reveal the correct reasoning, then "Got it" / "Missed".
 * Spacing (model.applyRetest): 3 → 7 days, mastered after 2 correct in a row
 * (with a final check 21 days later); a miss resets to 3 days.
 */
import { errorTypeById } from '../config.js';
import { applyRetest, isDue, todayISO, addDays, fmtDate, daysBetween } from '../model.js';
import { mistakesFor, testById, save, state } from '../store.js';
import { esc, toast } from '../ui.js';

// Session state survives re-renders (saving a result re-renders the screen).
let session = null; // { subject, queue: [ids], i, revealed, results: [{id, result, before}] }

export function renderRetest(root, subj) {
  if (session && session.subject !== subj.id) session = null;
  if (!session) return renderStart(root, subj);
  if (session.i >= session.queue.length) return renderDone(root, subj);
  renderCard(root, subj);
}

function dueList(sid) {
  const today = todayISO();
  return mistakesFor(sid).filter(m => isDue(m, today))
    // oldest-due first, then biggest mark losses
    .sort((a, b) => a.nextRetest.localeCompare(b.nextRetest) || (b.marksLost || 0) - (a.marksLost || 0));
}

function renderStart(root, subj) {
  const due = dueList(subj.id);
  const today = todayISO();
  const upcoming = mistakesFor(subj.id)
    .filter(m => m.nextRetest && m.nextRetest > today && daysBetween(today, m.nextRetest) <= 7)
    .sort((a, b) => a.nextRetest.localeCompare(b.nextRetest));
  const byDay = {};
  upcoming.forEach(m => { (byDay[m.nextRetest] ||= []).push(m); });

  root.innerHTML = `
    <section class="card quiz-start">
      <div class="quiz-hero"><span class="hero-num">${due.length}</span>
        <span>${due.length === 1 ? 'mistake is' : 'mistakes are'} due for a retest today</span></div>
      ${due.length
        ? `<button class="btn primary big" data-start>Start retest</button>
           <p class="muted small">You'll see the question first. Try it in your head or on paper, then tap to check.</p>`
        : `<p class="muted">Nothing due. New mistakes come up 3 days after you log them.</p>`}
    </section>
    <section class="card">
      <h3>Coming up (next 7 days)</h3>
      ${upcoming.length ? `<div class="upcoming">${Object.entries(byDay).map(([d, ms]) =>
        `<div class="up-row"><span class="up-day">${daysBetween(today, d) === 1 ? 'Tomorrow' : esc(fmtDate(d))}</span>
         <span class="muted">${ms.length} · ${esc(ms.slice(0, 3).map(m => m.subtopic || m.topic).join(', '))}${ms.length > 3 ? '…' : ''}</span></div>`).join('')}</div>`
        : '<p class="muted">Nothing scheduled this week.</p>'}
    </section>
    <section class="card">
      <h3>How spacing works</h3>
      <ol class="steps">
        <li><b>3 days</b> after logging: first retest.</li>
        <li><b>Got it</b> → next retest in 7 days.</li>
        <li><b>Got it</b> twice in a row → <b>mastered</b>, with one last check after 21 days.</li>
        <li><b>Missed</b> at any point → back to 3 days.</li>
      </ol>
    </section>`;

  root.querySelector('[data-start]')?.addEventListener('click', () => {
    session = { subject: subj.id, queue: due.map(m => m.id), i: 0, revealed: false, results: [] };
    renderRetest(root, subj);
  });
}

function renderCard(root, subj) {
  const m = state.mistakes.find(x => x.id === session.queue[session.i]);
  if (!m) { session.i++; return renderRetest(root, subj); } // deleted meanwhile
  const t = testById(m.testId);
  const et = errorTypeById(m.errorType);
  const n = session.queue.length;
  const prompt = m.prompt || `Recall ${m.questionNumber ? `question ${m.questionNumber}` : 'this question'}${t ? ` from ${t.name}` : ''}. What does a full-mark answer need?`;

  root.innerHTML = `
    <div class="quiz-top">
      <button class="btn ghost" data-quit>✕ End</button>
      <div class="progress" aria-label="Card ${session.i + 1} of ${n}"><span style="width:${(100 * session.i) / n}%"></span></div>
      <span class="muted">${session.i + 1} / ${n}</span>
    </div>
    <section class="card quiz-card">
      <div class="quiz-meta">
        <span class="chip">${esc(m.subtopic || m.topic || 'No topic')}</span>
        ${m.difficulty ? `<span class="chip">${esc(m.difficulty)}</span>` : ''}
        ${m.status === 'mastered' ? '<span class="chip ok">Mastery check</span>' : ''}
        <span class="muted small">${esc(t ? t.name : '')}${m.questionNumber ? ` · Q${esc(m.questionNumber)}` : ''} · ${esc(m.marksAvailable)} mark${m.marksAvailable == 1 ? '' : 's'}</span>
      </div>
      <p class="quiz-prompt">${esc(prompt)}</p>
      ${session.revealed ? `
        <div class="reveal">
          <div><span class="label">Correct reasoning</span><p>${esc(m.correctReasoning || 'No correct reasoning written yet. Edit this mistake in the log to add it.')}</p></div>
          ${m.myReason ? `<div><span class="label">Last time you…</span><p class="muted">${esc(m.myReason)}</p></div>` : ''}
          <div><span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || '')}</span></div>
        </div>
        <div class="quiz-actions">
          <button class="btn big miss" data-r="missed">Missed</button>
          <button class="btn big got" data-r="got">Got it</button>
        </div>`
      : `<button class="btn primary big reveal-btn" data-reveal>Show answer</button>`}
    </section>
    ${session.results.length ? '<div class="center"><button class="btn ghost small" data-undo>Undo last answer</button></div>' : ''}`;

  root.querySelector('[data-reveal]')?.addEventListener('click', () => { session.revealed = true; renderCard(root, subj); });
  root.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', async () => {
    const result = b.dataset.r;
    session.results.push({ id: m.id, result, before: m });
    session.i++; session.revealed = false;
    await save('mistakes', applyRetest(m, result)); // save() re-renders → next card
  }));
  root.querySelector('[data-undo]')?.addEventListener('click', async () => {
    const last = session.results.pop();
    session.i--; session.revealed = false;
    await save('mistakes', last.before);
    toast('Undone');
  });
  root.querySelector('[data-quit]').addEventListener('click', () => {
    if (session.results.length) { session.queue = session.queue.slice(0, session.i); renderRetest(root, subj); }
    else { session = null; renderRetest(root, subj); }
  });
}

function renderDone(root, subj) {
  const got = session.results.filter(r => r.result === 'got');
  const missed = session.results.filter(r => r.result === 'missed');
  const mastered = got.filter(r => state.mistakes.find(m => m.id === r.id)?.status === 'mastered' && r.before.status !== 'mastered');
  const name = id => { const m = state.mistakes.find(x => x.id === id); return m ? (m.subtopic || m.topic) : ''; };
  root.innerHTML = `
    <section class="card quiz-start">
      <div class="quiz-hero"><span class="hero-num">${got.length}/${session.results.length}</span><span>correct this session</span></div>
      <div class="legend">
        <span><i style="background:var(--ok)"></i>Got it <b>${got.length}</b></span>
        <span><i style="background:var(--bad)"></i>Missed <b>${missed.length}</b></span>
        <span><i style="background:var(--accent)"></i>Newly mastered <b>${mastered.length}</b></span>
      </div>
      ${missed.length ? `<p class="muted">Back in 3 days: ${esc(missed.map(r => name(r.id)).join(', '))}.</p>` : ''}
      ${mastered.length ? `<p class="muted">Mastered: ${esc(mastered.map(r => name(r.id)).join(', '))}. Final check on ${esc(fmtDate(addDays(todayISO(), 21)))}.</p>` : ''}
      <div class="btn-row center-row">
        <a class="btn" href="#/${subj.id}/practice">Go to practice</a>
        <button class="btn primary" data-again>Done</button>
      </div>
    </section>`;
  root.querySelector('[data-again]').addEventListener('click', () => { session = null; renderRetest(root, subj); });
}
