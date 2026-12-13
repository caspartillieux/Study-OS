/**
 * today.js — "Today's focus" at the top of each IB subject page.
 *
 * Up to three topics to focus on today, picked from your weak spots (the
 * sub-topics costing you the most marks on mistakes you haven't mastered):
 *   1.   always your biggest weak spot,
 *   2–3. two more, rotating day by day through the next five.
 * Each topic says what exactly to work on: the questions you lost marks on,
 * what the right answer needed, and one action for the main reason you lost
 * them. When only one topic stands out, it gets more detail.
 *
 * The picks are saved for the day, so the list doesn't change under you
 * (if a topic is cleared, e.g. all its mistakes are mastered, the next one
 * moves up). Tick a topic when you've done it; ticks feed the weekly report.
 */
import { errorTypeById, nounFor } from '../config.js?v=202612131724';
import { todayISO, fmtDate, daysBetween, addDays } from '../model.js?v=202612131724';
import { state, setSettings, testById, mistakesFor } from '../store.js?v=202612131724';
import { weakSpots } from '../analysis.js?v=202612131724';
import { esc } from '../ui.js?v=202612131724';
import { openMistakeForm } from './forms.js?v=202612131724';
import { openChat } from './chat.js?v=202612131724';
import { filterToSpot, renderLog } from './log.js?v=202612131724';

const MAX_TOPICS = 3;
const ROTATE_FROM = 5;   // topics 2–3 rotate through the next five weak spots
const LOG_DAYS = 60;     // how long ticked topics are remembered (weekly report)

/** One action per error type: what to do about the main reason marks were lost. */
const ACTION = {
  knowledge_gap:   'Re-learn it from your notes, write a short summary from memory, then answer one exam-style question on it.',
  guessed_correct: 'You got lucky before, so learn it properly: summarise it from memory, then check against your notes.',
  misread:         'Answer these again, first underlining what each question asks and any limits (units, number of points).',
  command_term:    'Answer these again doing exactly what the command term asks (for example, Explain: give a detailed account including reasons or causes).',
  careless:        'Redo the working slowly, checking each step, the units and the rounding.',
  time_pressure:   'Redo one against the clock, allowing the paper’s time per mark (total minutes ÷ total marks).',
  exam_technique:  'Check your answers against the mark scheme or criteria and note how each mark is earned.',
};

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const dayNumber = iso => Math.floor(new Date(iso + 'T12:00:00').getTime() / 86400000);
const labelOf = p => p.subtopic || `${p.topic} (general)`;
const qRef = m => m.questionNumber ? `${/^\d/.test(m.questionNumber) ? 'Q' : ''}${m.questionNumber}` : '';
const when = m => testById(m.testId)?.date || String(m.createdAt || '').slice(0, 10);

/** Today's picks for a subject (saved for the day, topped up if needed). */
function plan(subj) {
  const today = todayISO();
  const spots = weakSpots(subj.id);
  const byKey = new Map(spots.map(w => [w.key, w]));
  const f = state.settings.focus;
  const saved = f && f.date === today && f.subjects ? f.subjects[subj.id] : null;
  const done = new Set(saved ? saved.done || [] : []);

  // Keep today's picks that still have open mistakes, or that you've ticked.
  const picks = (saved ? saved.picks || [] : []).filter(p => byKey.has(p.key) || done.has(p.key));
  const pool = spots.slice(1, 1 + ROTATE_FROM);
  const d = dayNumber(today);
  const order = [spots[0], ...pool.map((_, i) => pool[(d + i) % pool.length]), ...spots.slice(1 + ROTATE_FROM)].filter(Boolean);
  for (const w of order) {
    if (picks.length >= MAX_TOPICS) break;
    if (!picks.some(p => p.key === w.key)) picks.push({ key: w.key, topic: w.topic, subtopic: w.subtopic });
  }

  const rec = { picks, done: [...done] };
  if (JSON.stringify(rec) !== JSON.stringify(saved ? { picks: saved.picks || [], done: saved.done || [] } : null) && picks.length) {
    // Remember the picks without re-drawing the page (we're in the middle of drawing it).
    const subjects = { ...(f && f.date === today ? f.subjects : {}), [subj.id]: rec };
    setSettings({ focus: { date: today, subjects } }, { quiet: true });
  }
  return { picks, done, byKey };
}

async function toggleDone(subj, pick) {
  const today = todayISO();
  const f = state.settings.focus && state.settings.focus.date === today ? state.settings.focus : { date: today, subjects: {} };
  const cur = f.subjects[subj.id] || { picks: [pick], done: [] };
  const done = new Set(cur.done || []);
  let log = (state.settings.focusLog || []).filter(e => !(e.date === today && e.sid === subj.id && e.key === pick.key));
  if (done.has(pick.key)) done.delete(pick.key);
  else { done.add(pick.key); log.push({ date: today, sid: subj.id, key: pick.key, label: labelOf(pick) }); }
  const cutoff = addDays(today, -LOG_DAYS);
  log = log.filter(e => e.date >= cutoff);
  await setSettings({ focus: { ...f, subjects: { ...f.subjects, [subj.id]: { ...cur, done: [...done] } } }, focusLog: log });
}

/** The "what exactly" lines for one topic: its open mistakes, biggest first. */
function specifics(w, max) {
  const ms = w.mistakes.slice().sort((a, b) => (Number(b.marksLost) || 0) - (Number(a.marksLost) || 0) || when(b).localeCompare(when(a)));
  const items = ms.slice(0, max).map(m => {
    const t = testById(m.testId);
    const ref = [qRef(m), t ? t.name : m.source].filter(Boolean).join(' · ');
    const q = clip(m.prompt, 120);
    const need = clip(m.correctReasoning, 140);
    return `<li>${ref ? `<b>${esc(ref)}</b>${q ? ': ' : ''}` : ''}${esc(q || (ref ? '' : 'A question in this topic'))}
      ${need ? `<span class="need">Needs: ${esc(need)}</span>` : '<span class="need missing">Write down what the right answer needed first (tap the mistake below to add it).</span>'}</li>`;
  });
  const more = ms.length - max;
  return `<ul class="focus-what">${items.join('')}</ul>${more > 0 ? `<p class="muted small">+ ${plural(more, 'more mistake')} on this topic in the list below.</p>` : ''}`;
}

export function renderToday(el, subj) {
  const today = todayISO();
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  const days = exam && exam.date ? daysBetween(today, exam.date) : null;
  const { picks, done, byKey } = plan(subj);
  const left = picks.filter(p => !done.has(p.key)).length;
  const detail = picks.length === 1 ? 4 : 2; // one topic → more detail

  const head = `
    <div class="card-head">
      <div><h3>Today’s focus</h3><p class="muted small">${esc(fmtDate(today))}${days != null && days >= 0 ? ` · ${esc(exam.label.replace(/ \(.*\)/, ''))} in ${plural(days, 'day')}` : ''}</p></div>
      ${picks.length ? `<span class="muted small">${left ? `${picks.length - left} of ${picks.length} done` : 'All done 🎉'}</span>` : ''}
    </div>`;

  if (!picks.length) {
    const any = mistakesFor(subj.id).length;
    el.innerHTML = head + `<div class="focus-empty">
      <p class="muted">${any
        ? `Every ${esc(subj.short)} mistake you’ve logged is mastered. Log the mistakes from your next marked ${esc(nounFor(subj).one)} to get new focus topics.`
        : `Log the mistakes from a marked ${esc(subj.short)} ${esc(nounFor(subj).one)} and this will show the topics costing you the most marks, with exactly what to work on.`}</p>
      <button class="btn" data-log-first>Log a mistake</button></div>`;
    el.querySelector('[data-log-first]').addEventListener('click', () => openMistakeForm(subj.id));
    return;
  }

  el.innerHTML = head + `<ol class="focus">${picks.map((p, i) => {
    const w = byKey.get(p.key);
    const isDone = done.has(p.key);
    let body;
    if (!w) {
      body = '<div class="focus-meta">All its mistakes are mastered.</div>';
    } else {
      const top = Object.entries(w.byError).sort((a, b) => b[1] - a[1])[0];
      const et = top && errorTypeById(top[0]);
      body = `
        <div class="focus-meta">${esc(w.topic)} · ${plural(w.marksLost, 'mark')} lost on ${plural(w.count, 'open mistake')}${et ? ` · mostly <span class="chip ${et.group === 'knowledge' ? 'k' : 't'}">${esc(et.label)}</span>` : ''}</div>
        ${specifics(w, detail)}
        ${et && ACTION[et.id] ? `<p class="focus-do"><b>Do:</b> ${esc(ACTION[et.id])}</p>` : ''}
        <div class="todo-links"><button class="linkish" data-ask>Ask Claude about this</button><button class="linkish" data-see>See its mistakes</button></div>`;
    }
    return `<li class="${isDone ? 'done' : ''}" data-key="${esc(p.key)}">
      <button class="tick" aria-pressed="${isDone}" aria-label="${isDone ? 'Mark not done' : 'Mark done'}: ${esc(labelOf(p))}" data-tick>✓</button>
      <div class="focus-main">
        <div class="focus-title"><span class="focus-n">${i + 1}</span>${esc(labelOf(p))}</div>
        ${body}
      </div>
    </li>`;
  }).join('')}</ol>`;

  el.querySelectorAll('li[data-key]').forEach(li => {
    const pick = picks.find(p => p.key === li.dataset.key);
    const w = byKey.get(pick.key);
    li.querySelector('[data-tick]').addEventListener('click', () => toggleDone(subj, pick));
    li.querySelector('[data-ask]')?.addEventListener('click', () => openChat(subj,
      `Help me with today's focus topic: ${labelOf(pick)} (${pick.topic}). Using my mistakes on it, explain exactly what I'm missing and how to get those marks, then give me two short practice questions on it with the mark-scheme points at the end.`));
    li.querySelector('[data-see]')?.addEventListener('click', () => {
      const logEl = document.querySelector('[data-log]');
      if (!logEl || !w) return;
      filterToSpot(subj, w);
      renderLog(logEl, subj);
      logEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}
