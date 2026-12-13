/**
 * satredo.js — "Redo": try SAT questions again from their screenshots.
 *
 * One question at a time: the question screenshot (never the answer), then
 * A–D buttons, a box for a typed answer, or "Show answer" when no correct
 * answer is saved. After answering: right or wrong, the correct answer,
 * Bluebook's explanation and how to improve. Every try is saved on the
 * mistake (rules in redo.js), and can be undone straight away.
 */
import { state, save, photosFor } from '../store.js?v=202612131724';
import { photoURL } from '../photos.js?v=202612131724';
import { fmtDate } from '../model.js?v=202612131724';
import { esc, openSheet, closeSheet } from '../ui.js?v=202612131724';
import { applyRedo, answerKey, checkAnswer, redoState, GAP_DAYS } from '../redo.js?v=202612131724';

/** Screenshots of Bluebook's answer and explanation stay hidden until you've answered. */
export const isAnswerPhoto = p => /answer|explanation|rationale|solution/i.test(p.caption || '');

const qLabel = m => m.questionNumber ? `${/^\d/.test(m.questionNumber) ? 'Q' : ''}${m.questionNumber}` : 'Question';
const src = m => (m.source || '').replace(/\s*\([^)]*\)/g, '').replace(/^Bluebook practice test/i, 'Practice test').replace(/Reading and Writing/i, 'R&W').replace(/,\s*/g, ' · ');

/** What a redo means for the mistake, in words. */
export function redoProgressText(m) {
  const s = redoState(m);
  if (m.status === 'mastered') return 'Mastered.';
  if (!s.tries) return 'Not redone yet.';
  if (s.right) return `1 of 2 correct redos. ${s.due ? 'Due again now' : `Redo it again from ${fmtDate(s.next)}`} to master it.`;
  return `Last redo was wrong, so the count starts again. ${s.due ? 'Due again now.' : `Due again from ${fmtDate(s.next)}.`}`;
}

/**
 * Redo a list of mistakes (ids, in order). `title` names the set,
 * e.g. "Redo: Algebra".
 */
export function startRedo(ids, { title = 'Redo' } = {}) {
  const list = ids.filter(id => state.mistakes.some(m => m.id === id));
  if (!list.length) return;
  let i = 0;
  let phase = 'ask';        // ask → shown (self-check: answer revealed) → result
  let last = null;          // { prev, rec, ok, answer, mastered, reopened } for the question on screen
  const results = [];       // { id, ok, mastered }
  let dlg;

  const get = () => state.mistakes.find(m => m.id === list[i]);

  const ask = m => {
    const qs = photosFor(m.id).filter(p => !isAnswerPhoto(p));
    const key = answerKey(m.correctAnswer);
    return `
      <p class="redo-meta"><b>${esc(qLabel(m))}</b> · ${esc(src(m) || 'No source')}${m.topic ? ` · ${esc(m.topic)}` : ''}</p>
      ${qs.length ? `<div class="shots">${qs.map(p => `<figure><button type="button" class="shot" data-photo="${esc(photoURL(p))}" aria-label="Open screenshot full screen"><img src="${esc(photoURL(p))}" alt="The question"></button></figure>`).join('')}</div>`
        : `<div class="q-part"><h4>The question</h4><p>${esc(m.prompt || 'No screenshot or question text saved for this one.')}</p></div>`}
      ${phase === 'shown' ? reveal(m, null) : !key
        ? `<div class="redo-answer"><p class="muted">No correct answer is saved for this question. Work it out, then check.</p>
           <button class="btn primary" data-show>Show answer</button></div>`
        : key.choice
          ? `<div class="redo-answer"><p class="label">Your answer</p><div class="choices">${['A', 'B', 'C', 'D'].map(c => `<button class="choice" data-choice="${c}">${c}</button>`).join('')}</div></div>`
          : `<form class="redo-answer spr" data-spr><label class="label" for="redo-in">Your answer</label>
              <div class="spr-row"><input id="redo-in" name="a" inputmode="decimal" autocomplete="off" autocapitalize="off" placeholder="Fraction or decimal"><button class="btn primary">Check</button></div>
              <p class="hint">Type it as you would in Bluebook: a fraction, or a decimal that fills the spaces.</p></form>`}
      <div class="actions"><button class="btn ghost" data-skip>Skip</button></div>`;
  };

  /** The answer, explanation and progress. `res` is null before a self-check is answered. */
  const reveal = (m, res) => {
    const ex = photosFor(m.id).filter(isAnswerPhoto);
    const s = redoState(m);
    const banner = !res ? ''
      : res.ok ? `<div class="redo-result ok"><b>Correct!</b>${m.correctAnswer ? ` The answer is ${esc(m.correctAnswer)}.` : ''}${res.mastered ? ' Mastered: two correct redos, a few days apart. 🎉' : ''}</div>`
        : `<div class="redo-result bad"><b>Not this time.</b>${res.answer ? ` You answered ${esc(res.answer)};` : ''}${m.correctAnswer ? ` ${res.answer ? 'the' : 'The'} answer is ${esc(m.correctAnswer)}.` : ''}${res.reopened ? ' It was mastered, so it\'s open again.' : ''}</div>`;
    return `
      ${banner}
      ${!res && m.correctAnswer ? `<div class="ans-box right"><span>Correct answer</span><b>${esc(m.correctAnswer)}</b></div>` : ''}
      ${ex.length ? `<div class="shots">${ex.map(p => `<figure><button type="button" class="shot" data-photo="${esc(photoURL(p))}" aria-label="Open screenshot full screen"><img src="${esc(photoURL(p))}" alt="${esc(p.caption || 'Explanation')}"></button><figcaption>${esc(p.caption || 'Explanation')}</figcaption></figure>`).join('')}</div>` : ''}
      <section class="q-part improve"><h4>How to improve</h4><p>${m.correctReasoning ? esc(m.correctReasoning) : '<span class="muted">Not written yet.</span>'}</p></section>
      ${res ? `<p class="muted small">${esc(res.mastered ? 'Mastered.' : redoProgressText(m))}${!res.ok && !s.right ? ` You need two correct redos at least ${GAP_DAYS} days apart.` : ''}</p>`
        : `<div class="redo-answer"><p class="label">Did you get it right?</p>
           <div class="btn-row"><button class="btn" data-self="no">No</button><button class="btn primary" data-self="yes">Yes</button></div></div>`}`;
  };

  const resultView = m => `
    <p class="redo-meta"><b>${esc(qLabel(m))}</b> · ${esc(src(m) || 'No source')}${m.subtopic ? ` · ${esc(m.subtopic)}` : ''}</p>
    ${reveal(m, last)}
    <div class="actions"><button class="btn ghost" data-undo>Undo this answer</button><span class="spacer"></span>
      ${list.length === 1 ? '<button class="btn primary" data-close>Done</button>'
        : `<button class="btn primary" data-next>${i < list.length - 1 ? 'Next question' : 'Finish'}</button>`}</div>`;

  const summary = () => {
    const right = results.filter(r => r.ok).length, mastered = results.filter(r => r.mastered).length;
    return `<div class="redo-done">
      <p class="lead">${results.length ? `You got <b>${right} of ${results.length}</b> right.` : 'No questions answered.'}${mastered ? ` <b>${mastered}</b> mastered. 🎉` : ''}</p>
      ${results.length ? `<ul class="plain">${results.map(r => { const m = state.mistakes.find(x => x.id === r.id);
        return m ? `<li>${r.ok ? '✓' : '✗'} ${esc(qLabel(m))} · ${esc(src(m))}${r.mastered ? ' · mastered' : ''}</li>` : ''; }).join('')}</ul>` : ''}
      <p class="muted small">Questions you got right come back after ${GAP_DAYS} days; ones you got wrong come back tomorrow.</p>
      <div class="actions"><button class="btn primary" data-close>Done</button></div></div>`;
  };

  const draw = () => {
    const m = get();
    const head = dlg.querySelector('.sheet-head h2');
    if (phase === 'done' || !m) {
      head.textContent = `${title}: done`;
      dlg.querySelector('.sheet-body').innerHTML = summary();
      return;
    }
    head.textContent = list.length === 1 ? title : `${title} · ${i + 1} of ${list.length}`;
    const body = dlg.querySelector('.sheet-body');
    body.innerHTML = phase === 'result' ? resultView(m) : ask(m);
    body.scrollTop = 0;
  };

  const answer = async (ok, given) => {
    const m = get();
    const { rec, mastered, reopened } = applyRedo(m, ok, given);
    last = { prev: m, ok, answer: given, mastered, reopened };
    results.push({ id: m.id, ok, mastered });
    phase = 'result';
    await save('mistakes', rec);
    draw();
  };
  const next = () => {
    last = null;
    if (i < list.length - 1) { i++; phase = 'ask'; } else if (!results.length) return closeSheet(dlg);
    else phase = 'done';
    draw();
  };

  dlg = openSheet({ title, wide: true, body: '', onMount: d => {
    d.addEventListener('click', async e => {
      const t = e.target.closest('button');
      if (!t || t.closest('.sheet-head')) return;
      const m = get();
      if (t.dataset.choice) return answer(checkAnswer(m.correctAnswer, t.dataset.choice), t.dataset.choice);
      if (t.hasAttribute('data-show')) { phase = 'shown'; return draw(); }
      if (t.dataset.self) return answer(t.dataset.self === 'yes', '');
      if (t.hasAttribute('data-skip')) return next();
      if (t.hasAttribute('data-next')) return next();
      if (t.hasAttribute('data-undo') && last) {
        await save('mistakes', last.prev);
        results.pop(); last = null; phase = 'ask';
        return draw();
      }
    });
    d.addEventListener('submit', e => {
      if (!e.target.matches('[data-spr]')) return;
      e.preventDefault();
      const v = e.target.a.value.trim();
      if (!v) return e.target.a.focus();
      answer(checkAnswer(get().correctAnswer, v), v);
    });
  } });
  dlg.classList.add('redo-sheet');
  draw();
}
