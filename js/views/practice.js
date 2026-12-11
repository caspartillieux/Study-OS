/**
 * practice.js — the practice queue, grouped by weak spot (most marks lost first).
 *
 * Item types:
 *  sat_bank — writes out the exact College Board Question Bank filter path
 *  ib_ref   — session / paper / question (no link: accessed through school)
 *  custom   — your own question with a hidden mark scheme
 *  youtube  — a video link
 */
import { PRACTICE_TYPES, SAT_BANK_URL, SAT_DIFFICULTIES } from '../config.js?v=202612111930';
import { makePractice } from '../model.js?v=202612111930';
import { state, save, remove, practiceFor, topicsFor, mistakesFor } from '../store.js?v=202612111930';
import { weakSpots } from '../analysis.js?v=202612111930';
import { esc, openSheet, closeSheet, field, input, textarea, select, formData, toast, confirmBox, segmented } from '../ui.js?v=202612111930';

const view = {}; // per subject: { show: 'todo' | 'all' }

/** "Assessment: SAT → Test: Math → Domain: … → Skill: … → Difficulty: …" */
export function satPath(p) {
  const dom = topicsFor('sat').tree.find(t => t.topic === p.topic);
  const parts = [
    ['Assessment', 'SAT'],
    ['Test', dom?.section || 'Math or Reading and Writing'],
    ['Domain', p.topic || 'any'],
    ['Skill', p.subtopic || 'any'],
    ['Difficulty', p.difficulty || 'any'],
  ];
  return parts;
}

export function renderPractice(root, subj) {
  const v = view[subj.id] ||= { show: 'todo' };
  const items = practiceFor(subj.id);
  const openRank = new Map(weakSpots(subj.id).map((w, i) => [w.key, { i, marks: w.marksLost }]));
  const allSpots = weakSpots(subj.id, { includeMastered: true });

  // Build groups: every weak spot that has items or open marks, in rank order.
  const groups = new Map();
  const keyOf = x => `${x.topic}||${x.subtopic}`;
  for (const w of allSpots) groups.set(w.key, { key: w.key, topic: w.topic, subtopic: w.subtopic, openMarks: openRank.get(w.key)?.marks || 0, items: [], spot: w });
  for (const p of items) {
    const k = keyOf(p);
    if (!groups.has(k)) groups.set(k, { key: k, topic: p.topic, subtopic: p.subtopic, openMarks: 0, items: [], spot: null });
    groups.get(k).items.push(p);
  }
  const list = [...groups.values()]
    .filter(g => g.items.length || g.openMarks)
    .sort((a, b) => b.openMarks - a.openMarks || (b.spot?.marksLost || 0) - (a.spot?.marksLost || 0));
  const todo = items.filter(p => !p.done).length;

  root.innerHTML = `<div class="view">
    <div class="toolbar">
      <div class="muted grow">${todo} to do · ${items.length - todo} done</div>
      ${segmented('show', [{ value: 'todo', label: 'To do' }, { value: 'all', label: 'All' }], v.show)}
      <button class="btn primary" data-add>+ Add</button>
    </div>
    ${list.length ? list.map(g => group(subj, g, v.show)).join('')
      : `<div class="card empty"><p>No practice yet.</p><p class="muted">Practice items attach to your weak spots. Log some mistakes, or tap + Add.</p></div>`}</div>`;

  root.querySelector('[data-seg="show"]').addEventListener('click', e => {
    const b = e.target.closest('[data-value]'); if (!b) return;
    v.show = b.dataset.value; renderPractice(root, subj);
  });
  root.querySelector('[data-add]').addEventListener('click', () => openPracticeForm(subj));
  // Listen on the fresh wrapper (not #main) so listeners don't pile up across re-renders.
  root.firstElementChild.addEventListener('click', async e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const g = list.find(x => x.key === el.dataset.key);
    const p = state.practiceItems.find(x => x.id === el.dataset.id);
    switch (el.dataset.act) {
      case 'toggle': await save('practiceItems', { ...p, done: !p.done, updatedAt: new Date().toISOString() }); break;
      case 'edit': openPracticeForm(subj, p); break;
      case 'add': openPracticeForm(subj, null, { topic: g.topic, subtopic: g.subtopic }); break;
      case 'quick-sat': { // one tap: Question Bank filter for this skill at the hardest difficulty you've missed
        const diffs = (g.spot?.mistakes || []).map(m => m.difficulty).filter(Boolean);
        const difficulty = SAT_DIFFICULTIES.slice().reverse().find(d => diffs.includes(d)) || '';
        await save('practiceItems', makePractice({ subject: subj.id, type: 'sat_bank', topic: g.topic, subtopic: g.subtopic, difficulty,
          title: `${g.subtopic || g.topic}${difficulty ? ` (${difficulty})` : ''}: 10 questions` }));
        toast('Question Bank filter added');
        break;
      }
    }
  });
}

function group(subj, g, show) {
  const visible = g.items.filter(p => show === 'all' || !p.done)
    .sort((a, b) => Number(a.done) - Number(b.done));
  const doneN = g.items.filter(p => p.done).length;
  if (!visible.length && show === 'todo' && g.items.length) {
    return `<section class="card pgroup compact"><div class="card-head"><div><h3>${esc(g.subtopic || g.topic)}</h3><p class="muted small">${esc(g.topic)}</p></div>
      <span class="chip ok">All ${g.items.length} done</span></div></section>`;
  }
  return `<section class="card pgroup">
    <div class="card-head">
      <div><h3>${esc(g.subtopic || g.topic || 'No topic')}</h3>
        <p class="muted small">${esc(g.topic)}${g.openMarks ? ` · <b>${g.openMarks}</b> open marks lost` : ''}${g.items.length ? ` · ${doneN}/${g.items.length} done` : ''}</p></div>
      <div class="btn-row">
        ${subj.kind === 'sat' && !g.items.some(p => p.type === 'sat_bank') ? `<button class="btn small" data-act="quick-sat" data-key="${esc(g.key)}">+ Question Bank filter</button>` : ''}
        <button class="btn small" data-act="add" data-key="${esc(g.key)}">+ Add</button>
      </div>
    </div>
    ${visible.length ? `<div class="list">${visible.map(item).join('')}</div>` : '<p class="muted small">No practice items for this weak spot yet.</p>'}
  </section>`;
}

function item(p) {
  const typeLabel = PRACTICE_TYPES.find(t => t.id === p.type)?.label || p.type;
  let body = '';
  if (p.type === 'sat_bank') {
    body = `<ol class="path">${satPath(p).map(([k, v]) => `<li><span class="muted">${k}</span> ${esc(v)}</li>`).join('')}</ol>
      <a class="btn small" href="${SAT_BANK_URL}" target="_blank" rel="noopener">Open Question Bank ↗</a>`;
  } else if (p.type === 'ib_ref') {
    const r = p.ib || {};
    body = `<p class="ibref">${[r.session, r.paper && `Paper ${r.paper}`, r.question && `Q${r.question}`].filter(Boolean).map(esc).join(' · ') || esc(p.content) || 'No reference yet'}</p>
      ${p.content && (r.session || r.paper) ? `<p class="muted small">${esc(p.content)}</p>` : ''}
      <p class="muted small">Open it through your school's past-paper access.</p>`;
  } else if (p.type === 'custom') {
    body = `<p class="qtext">${esc(p.content)}</p>
      ${p.markScheme ? `<details><summary>Show mark scheme</summary><p>${esc(p.markScheme)}</p></details>` : ''}`;
  } else if (p.type === 'youtube') {
    body = /^https:\/\//.test(p.url) ? `<a class="btn small" href="${esc(p.url)}" target="_blank" rel="noopener">Watch on YouTube ↗</a>` : '';
  }
  return `<div class="pitem ${p.done ? 'done' : ''}">
    <button class="tick" data-act="toggle" data-id="${esc(p.id)}" aria-pressed="${p.done}" aria-label="${p.done ? 'Mark not done' : 'Mark done'}">${p.done ? '✓' : ''}</button>
    <div class="pitem-main">
      <div class="row-title">${esc(p.title)}</div>
      <div class="row-sub">${esc(typeLabel)}</div>
      ${body}
    </div>
    <button class="icon-btn" data-act="edit" data-id="${esc(p.id)}" aria-label="Edit">✎</button>
  </div>`;
}

/* ---------- Add / edit form ---------- */

export function openPracticeForm(subj, existing = null, preset = {}) {
  const p = existing || makePractice({ subject: subj.id, type: subj.kind === 'sat' ? 'sat_bank' : 'ib_ref', ...preset });
  const types = PRACTICE_TYPES.filter(t => subj.kind === 'sat' ? t.id !== 'ib_ref' : t.id !== 'sat_bank');
  const topicOpts = topicsFor(subj.id).tree.map(t => ({ group: t.topic, options: [{ value: `${t.topic}||`, label: `${t.topic} (general)` }, ...t.subtopics.map(s => ({ value: `${t.topic}||${s}`, label: s }))] }));
  const tv = p.topic ? `${p.topic}||${p.subtopic}` : '';
  if (tv && !topicOpts.some(g => g.options.some(o => o.value === tv))) topicOpts.unshift({ value: tv, label: `${p.subtopic || p.topic} (not in list)` });
  const ms = mistakesFor(subj.id);

  openSheet({
    title: existing ? 'Edit practice item' : 'Add practice item',
    wide: true,
    body: `<form class="grid-form">
      ${field('Type', select('type', types.map(t => ({ value: t.id, label: t.label })), p.type))}
      ${field(subj.kind === 'sat' ? 'Domain → Skill' : 'Topic → Subtopic', select('topicPair', [{ value: '', label: 'Choose…' }, ...topicOpts], tv, 'required'))}
      ${field('Linked mistake (optional)', select('mistakeId', [{ value: '', label: '— none —' }, ...ms.map(m => ({ value: m.id, label: `${m.questionNumber ? 'Q' + m.questionNumber + ' · ' : ''}${m.subtopic || m.topic}` }))], p.mistakeId))}
      ${field('Title', input('title', p.title, 'required placeholder="e.g. Enzyme explain drill"'), { full: true })}
      <div class="full grid-form sub" data-for="sat_bank">
        ${field('Difficulty', select('difficulty', ['', ...SAT_DIFFICULTIES].map(d => ({ value: d, label: d || 'Any' })), p.difficulty))}
        <p class="muted small">The Question Bank path is written out from the domain, skill and difficulty.</p>
      </div>
      <div class="full grid-form sub" data-for="ib_ref">
        ${field('Session', input('ib_session', p.ib?.session || '', 'placeholder="May 2024 TZ1"'))}
        ${field('Paper', input('ib_paper', p.ib?.paper || '', 'placeholder="2"'))}
        ${field('Question', input('ib_question', p.ib?.question || '', 'placeholder="3b"'))}
      </div>
      <div class="full grid-form sub one" data-for="custom">
        ${field('Question', textarea('content', p.content, 'rows="3"'), { full: true })}
        ${field('Mark scheme', textarea('markScheme', p.markScheme, 'rows="3"'), { full: true })}
      </div>
      <div class="full grid-form sub one" data-for="youtube">
        ${field('YouTube link', input('url', p.url, 'type="url" inputmode="url" placeholder="https://www.youtube.com/watch?v=…"'), { full: true })}
      </div>
      <label class="check full"><input type="checkbox" name="done" ${p.done ? 'checked' : ''}> Done</label>
      <div class="actions full">
        ${existing ? '<button type="button" class="btn danger ghost" data-del>Delete</button>' : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Save</button>
      </div>
    </form>`,
    onMount: dlg => {
      const form = dlg.querySelector('form');
      const sync = () => dlg.querySelectorAll('[data-for]').forEach(d => { d.hidden = d.dataset.for !== form.type.value; });
      form.type.addEventListener('change', sync); sync();
      // Picking a mistake fills in its topic.
      form.mistakeId.addEventListener('change', () => {
        const m = ms.find(x => x.id === form.mistakeId.value);
        if (m && [...form.topicPair.options].some(o => o.value === `${m.topic}||${m.subtopic}`)) form.topicPair.value = `${m.topic}||${m.subtopic}`;
        if (m && m.difficulty && !form.difficulty.value) form.difficulty.value = m.difficulty;
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const d = formData(form);
        if (d.type === 'youtube' && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(d.url)) return toast('Use a youtube.com or youtu.be link');
        const [topic, subtopic] = (d.topicPair || '||').split('||');
        const rec = makePractice({ ...p, ...d, topic, subtopic, subject: subj.id, done: !!d.done,
          ib: d.type === 'ib_ref' ? { session: d.ib_session, paper: d.ib_paper, question: d.ib_question } : null,
          url: d.type === 'youtube' ? d.url : '' });
        await save('practiceItems', rec);
        closeSheet(dlg); toast('Practice saved');
      });
      dlg.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmBox('Delete this practice item?')) return;
        await remove('practiceItems', p.id); closeSheet(dlg);
      });
    },
  });
}
