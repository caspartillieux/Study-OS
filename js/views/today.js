/**
 * today.js — the "Today" to-do list at the top of each subject page.
 *
 * Each day the app writes a short list from your data:
 *   - the weak spots to focus on (rotating through your top few, day by day)
 *   - one technique drill, for the error type costing you the most marks
 *   - mistakes that still need their correct reasoning written down
 *   - practice items you imported from Claude and haven't done yet
 * You can tick items off and add your own. The list is saved for the day,
 * so it doesn't change under you; unfinished items you added carry over.
 */
import { SAT_BANK_URL } from '../config.js?v=202612111944';
import { todayISO, fmtDate, daysBetween } from '../model.js?v=202612111944';
import { state, setSetting, save, mistakesFor, testsFor, practiceFor, testById, topicsFor } from '../store.js?v=202612111944';
import { weakSpots, errorBreakdown } from '../analysis.js?v=202612111944';
import { esc } from '../ui.js?v=202612111944';
import { openMistakeForm, openTestForm } from './forms.js?v=202612111944';
import { openChat } from './chat.js?v=202612111944';

/* One practical drill per technique error type. */
const DRILLS = {
  misread:        { ib: 'Re-read 3 old questions and underline exactly what each one asks before answering', sat: 'For 10 questions, say what the question asks in your own words before you look at the options' },
  command_term:   { ib: 'Rewrite 2 old answers so they do exactly what the command term asks (describe, explain, evaluate…)', sat: 'For 10 questions, underline the key instruction words before answering' },
  careless:       { ib: 'Redo 5 calculation questions slowly, checking units and every step', sat: 'Redo 10 Math questions slowly, checking each answer by plugging it back in' },
  time_pressure:  { ib: 'Do one past-paper question against the clock: about 1.2 minutes per mark', sat: 'Do a timed set of 10 questions: about 70 seconds each' },
  exam_technique: { ib: 'Mark 2 old answers against the mark scheme and note how each mark is earned', sat: 'For 10 questions, cross out two wrong options before choosing' },
};

const marks = n => `${n} mark${n === 1 ? '' : 's'}`;
const dayNumber = iso => Math.floor(new Date(iso + 'T12:00:00').getTime() / 86400000);

/** Build today's suggested items for a subject. */
function suggest(subj) {
  const sid = subj.id;
  const isSat = subj.kind === 'sat';
  const today = todayISO();
  const items = [];
  const ms = mistakesFor(sid);

  if (!testsFor(sid).length) items.push({ id: 'start-test', kind: 'add-test', text: `Add your latest ${subj.short} test`, sub: 'Snap a photo of the front page and the score is read for you.' });
  if (!ms.length) items.push({ id: 'start-log', kind: 'log', text: `Log the mistakes from your latest ${subj.short} paper`, sub: 'Weak spots and focus topics appear once mistakes are logged.' });

  // Focus topics: two of the top four weak spots, rotating each day.
  const spots = weakSpots(sid).slice(0, 4);
  const pick = [];
  for (let i = 0; i < Math.min(2, spots.length); i++) pick.push(spots[(dayNumber(today) + i) % spots.length]);
  for (const w of pick) {
    const name = w.subtopic || `${w.topic} (general)`;
    if (isSat) {
      const section = topicsFor('sat').tree.find(t => t.topic === w.topic)?.section || '';
      items.push({ id: `focus-${w.key}`, kind: 'focus', text: `Practise ${name}`, link: SAT_BANK_URL, linkLabel: 'Question Bank',
        sub: `${marks(w.marksLost)} lost · Question Bank: SAT → ${section || 'section'} → ${w.topic} → ${name} → Medium and Hard, 10 questions.` });
    } else {
      items.push({ id: `focus-${w.key}`, kind: 'focus', text: `Re-learn ${name}`,
        sub: `${marks(w.marksLost)} lost · ${w.topic}. Make a one-page summary, then try two past-paper questions on it through your school's past-paper access.` });
    }
  }

  // One technique drill, for the technique error costing the most open marks.
  const tech = errorBreakdown(sid, { includeMastered: false }).rows
    .filter(r => r.group === 'technique' && r.marks > 0).sort((a, b) => b.marks - a.marks)[0];
  if (tech && DRILLS[tech.id]) {
    items.push({ id: `drill-${tech.id}`, kind: 'drill', text: DRILLS[tech.id][isSat ? 'sat' : 'ib'], sub: `${tech.label}: ${marks(tech.marks)} lost on open mistakes.` });
  }

  // Mistakes still missing their correct reasoning (oldest first, max 2).
  ms.filter(m => m.status !== 'mastered' && !String(m.correctReasoning || '').trim())
    .sort((a, b) => (testById(a.testId)?.date || a.createdAt).localeCompare(testById(b.testId)?.date || b.createdAt))
    .slice(0, 2)
    .forEach(m => {
      const t = testById(m.testId);
      const q = m.questionNumber ? `${/^\d/.test(m.questionNumber) ? 'Q' : ''}${m.questionNumber}` : 'a question';
      items.push({ id: `why-${m.id}`, kind: 'mistake', ref: m.id, text: `Write the correct reasoning for ${q}${t ? ` (${t.name})` : ''}`, sub: m.subtopic || m.topic || '' });
    });

  // Practice items imported from Claude that aren't done (max 2).
  practiceFor(sid).filter(p => !p.done).slice(0, 2)
    .forEach(p => items.push({ id: `prac-${p.id}`, kind: 'practice', ref: p.id, text: p.title || 'Practice item', sub: [p.subtopic, p.content].filter(Boolean).join(' · ').slice(0, 140) }));

  return items.map(i => ({ ...i, done: false }));
}

const signature = sid => `${testsFor(sid).length}/${mistakesFor(sid).length}/${mistakesFor(sid).filter(m => m.status === 'mastered').length}`;

/** Today's list for a subject: saved one, or a fresh one if it's a new day. */
function listFor(subj) {
  const today = todayISO();
  const saved = state.settings.today || {};
  const prev = saved.lists?.[subj.id];
  if (saved.date === today && prev) {
    // If your data changed and you haven't ticked any suggestion yet, refresh quietly.
    if (prev.sig !== signature(subj.id) && !prev.items.some(i => i.kind !== 'own' && i.done)) return build(subj, prev.items.filter(i => i.kind === 'own'));
    return prev;
  }
  // New day: keep your own unfinished items.
  const carry = saved.date !== today ? (prev?.items || []).filter(i => i.kind === 'own' && !i.done) : [];
  return build(subj, carry);
}

function build(subj, own = []) {
  return { sig: signature(subj.id), items: [...suggest(subj), ...own] };
}

async function store(subj, list) {
  const cur = state.settings.today || {};
  const today = todayISO();
  const lists = cur.date === today ? { ...cur.lists } : {};
  lists[subj.id] = list;
  await setSetting('today', { date: today, lists });
}

export function renderToday(el, subj) {
  const list = listFor(subj);
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  const days = exam?.date ? daysBetween(todayISO(), exam.date) : null;
  const left = list.items.filter(i => !i.done).length;

  el.innerHTML = `
    <div class="card-head">
      <div><h3>Today</h3><p class="muted small">${esc(fmtDate(todayISO()))}${days != null && days >= 0 ? ` · ${esc(exam.label.replace(/ \(.*\)/, ''))} in ${days} day${days === 1 ? '' : 's'}` : ''}</p></div>
      <span class="muted small">${list.items.length ? (left ? `${left} to do` : 'All done 🎉') : ''}</span>
    </div>
    ${list.items.length ? `<ul class="todo">${list.items.map(i => `
      <li class="${i.done ? 'done' : ''}" data-id="${esc(i.id)}">
        <button class="tick" aria-pressed="${i.done}" aria-label="${i.done ? 'Mark not done' : 'Mark done'}" data-tick>✓</button>
        <div class="todo-main">
          <div class="todo-text">${esc(i.text)}${i.kind === 'drill' ? ' <span class="chip t">Technique</span>' : ''}</div>
          ${i.sub ? `<div class="todo-sub">${esc(i.sub)}</div>` : ''}
          <div class="todo-links">
            ${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.linkLabel || 'Open')} ↗</a>` : ''}
            ${i.kind === 'mistake' ? '<button class="linkish" data-open>Open mistake</button>' : ''}
            ${i.kind === 'log' ? '<button class="linkish" data-open>Log a mistake</button>' : ''}
            ${i.kind === 'add-test' ? '<button class="linkish" data-open>Add from photo</button>' : ''}
            ${i.kind === 'focus' || i.kind === 'drill' ? '<button class="linkish" data-ask>Ask Claude for help</button>' : ''}
            ${i.kind === 'own' ? '<button class="linkish muted" data-remove>Remove</button>' : ''}
          </div>
        </div>
      </li>`).join('')}</ul>` : '<p class="muted">Nothing suggested yet.</p>'}
    <form class="todo-add" autocomplete="off">
      <input name="text" placeholder="Add your own task for today…" aria-label="Add a task">
      <button class="btn" type="submit">Add</button>
    </form>`;

  const update = fn => { fn(list); store(subj, list); };
  el.querySelectorAll('li[data-id]').forEach(li => {
    const item = list.items.find(i => i.id === li.dataset.id);
    li.querySelector('[data-tick]').addEventListener('click', async () => {
      update(() => { item.done = !item.done; });
      if (item.kind === 'practice') {
        const p = state.practiceItems.find(p => p.id === item.ref);
        if (p) await save('practiceItems', { ...p, done: item.done, updatedAt: new Date().toISOString() });
      }
    });
    li.querySelector('[data-open]')?.addEventListener('click', () => {
      if (item.kind === 'mistake') openMistakeForm(subj.id, state.mistakes.find(m => m.id === item.ref));
      else if (item.kind === 'log') openMistakeForm(subj.id);
      else if (item.kind === 'add-test') openTestForm(subj.id, null, null, { pickPhoto: true });
    });
    li.querySelector('[data-ask]')?.addEventListener('click', () => openChat(subj,
      item.kind === 'focus' ? `Help me with today's focus: ${item.text.replace(/^(Practise|Re-learn) /, '')}. Explain the key ideas simply, point out what I keep getting wrong from my mistakes, then give me 3 practice questions with answers hidden at the end.`
        : `Help me with this technique drill: ${item.text}. Show me how to do it well, using my own mistakes as examples.`));
    li.querySelector('[data-remove]')?.addEventListener('click', () => update(l => { l.items = l.items.filter(i => i !== item); }));
  });
  el.querySelector('.todo-add').addEventListener('submit', e => {
    e.preventDefault();
    const text = e.target.text.value.trim(); if (!text) return;
    update(l => { l.items.push({ id: `own-${Date.now()}`, kind: 'own', text, done: false }); });
  });
}
