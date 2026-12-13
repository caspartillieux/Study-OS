/**
 * satmistakes.js — the SAT "Mistakes" area.
 *
 *   Page:     Reading and Writing, then Math. One box per official College
 *             Board domain, with its number of open mistakes and how many
 *             are due to redo. Then the word list.
 *   Box  →    a sheet listing the domain's questions, grouped by official
 *             skill (open first, mastered underneath), with Redo and a
 *             "Practice" link per skill.
 *   Question → a sheet with the screenshots, your answer and the correct
 *             one, what went wrong, how to improve, Redo, its words, and
 *             where to practise the skill.
 *
 * Open sheets redraw themselves when data changes (e.g. after an edit or
 * "Mark as mastered"), and stop listening once closed.
 */
import { SAT_SECTIONS, SAT_DOMAIN_INFO, SAT_TIPS, SAT_BANK_URL, errorTypeById } from '../config.js?v=202612131730';
import { mistakesFor, topicsFor, photosFor, testById, save, onChange, offChange, state } from '../store.js?v=202612131730';
import { photoURL } from '../photos.js?v=202612131730';
import { fmtDate, todayISO } from '../model.js?v=202612131730';
import { esc, openSheet, closeSheet, toast } from '../ui.js?v=202612131730';
import { openMistakeForm } from './forms.js?v=202612131730';
import { redoState } from '../redo.js?v=202612131730';
import { startRedo, redoProgressText } from './satredo.js?v=202612131730';
import { renderWordsCard, wordsFor, openWordForm } from './satwords.js?v=202612131730';

const OTHER = '__other';
const isOpen = m => m.status !== 'mastered';
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const isDue = m => redoState(m).due;

/** Where a mistake came from, short: "Practice test 8 · R&W module 1". */
export function shortSource(m) {
  const s = m.source || testById(m.testId)?.name || '';
  return s
    .replace(/\s*\([^)]*\)/g, '')                 // drop "(30 Nov 2026)"
    .replace(/^Bluebook practice test/i, 'Practice test')
    .replace(/Reading and Writing/i, 'R&W')
    .replace(/,\s*/g, ' · ')
    .trim();
}
const qLabel = m => m.questionNumber ? `${/^\d/.test(m.questionNumber) ? 'Q' : ''}${m.questionNumber}` : '';

/** Domains of the SAT topic list, by section: { 'Math': [{topic, subtopics}], ... } */
function domainsBySection(subj) {
  const tree = topicsFor(subj.id).tree;
  const out = Object.fromEntries(SAT_SECTIONS.map(s => [s, []]));
  for (const t of tree) (out[t.section] ||= []).push(t);
  return out;
}

function byQuestion(a, b) {
  return shortSource(a).localeCompare(shortSource(b), undefined, { numeric: true })
    || String(a.questionNumber).localeCompare(String(b.questionNumber), undefined, { numeric: true });
}

/** Mistakes in the order the page shows them: section, domain, skill, then question. */
function inPageOrder(subj, ms) {
  const order = Object.values(domainsBySection(subj)).flat();
  const di = m => { const i = order.findIndex(t => t.topic === m.topic); return i < 0 ? 99 : i; };
  const si = m => { const t = order[di(m)]; const i = t ? t.subtopics.indexOf(m.subtopic) : -1; return i < 0 ? 99 : i; };
  return ms.slice().sort((a, b) => di(a) - di(b) || si(a) - si(b) || byQuestion(a, b));
}

/* ---------- The page section ---------- */
export function renderSatMistakes(root, subj) {
  const ms = mistakesFor(subj.id);
  const sections = domainsBySection(subj);
  const known = new Set(Object.values(sections).flat().map(t => t.topic));
  const others = ms.filter(m => !known.has(m.topic));
  const due = inPageOrder(subj, ms.filter(isDue));
  const upcoming = ms.filter(m => isOpen(m) && !isDue(m)).map(m => redoState(m).next).sort()[0];

  const box = (key, name, mine) => {
    const open = mine.filter(isOpen).length, done = mine.length - open, d = mine.filter(isDue).length;
    const info = SAT_DOMAIN_INFO[key];
    return `<button class="domain-box${open ? '' : ' clear'}" data-domain="${esc(key)}">
      <span class="domain-name">${esc(name)}</span>
      <span class="domain-count"><b>${open}</b><span>${open === 1 ? 'open mistake' : 'open mistakes'}</span></span>
      <span class="domain-foot">${d ? `<span class="chip redo">${d} to redo</span>` : ''}${done ? `<span class="chip status-mastered">${done} mastered</span>` : ''}${info ? `<span class="muted">${esc(info.share)} of the section</span>` : ''}</span>
    </button>`;
  };

  root.innerHTML = `
    <div class="card-head mistakes-head">
      <p class="muted">Tap a box to see its questions. <b>Redo</b> tries them again from the screenshot: two right answers, a few days apart, masters a question.</p>
      <div class="btn-row">${due.length ? `<button class="btn primary" data-redo-due>Redo ${plural(due.length, 'question')}</button>` : ''}<button class="btn${due.length ? '' : ' primary'}" data-add>Log mistake</button></div>
    </div>
    ${!due.length && upcoming ? `<p class="muted small redo-next">No redos due today. Next one: ${esc(fmtDate(upcoming))}.</p>` : ''}
    ${Object.entries(sections).filter(([, ts]) => ts.length).map(([sec, ts]) => {
      const open = ms.filter(m => isOpen(m) && ts.some(t => t.topic === m.topic)).length;
      return `<section class="sat-section">
        <div class="sat-section-head"><h3>${esc(sec)}</h3><span class="muted">${plural(open, 'open mistake')}</span></div>
        <div class="domain-grid">${ts.map(t => box(t.topic, t.topic, ms.filter(m => m.topic === t.topic))).join('')}</div>
      </section>`;
    }).join('')}
    ${others.length ? `<section class="sat-section">
      <div class="sat-section-head"><h3>Not sorted yet</h3><span class="muted">no domain chosen</span></div>
      <div class="domain-grid">${box(OTHER, 'No domain', others)}</div>
    </section>` : ''}
    ${ms.length ? '' : `<div class="empty"><p>No SAT mistakes yet.</p><p class="muted">Tap <b>Log mistake</b>, or paste JSON from Claude in Settings.</p></div>`}
    <section class="card words-card" data-words></section>`;

  root.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id));
  root.querySelector('[data-redo-due]')?.addEventListener('click', () => startRedo(due.map(m => m.id), { title: 'Redo' }));
  root.querySelectorAll('[data-domain]').forEach(b => b.addEventListener('click', () => openDomain(subj, b.dataset.domain)));
  renderWordsCard(root.querySelector('[data-words]'), subj, { openMistake: id => openMistakeDetail(subj, id) });
}

/* ---------- A domain: its questions, grouped by skill ---------- */
export function openDomain(subj, topic) {
  const isOther = topic === OTHER;
  const title = isOther ? 'No domain' : topic;
  let dlg;
  let mine = [];
  const draw = () => {
    const tree = topicsFor(subj.id).tree;
    const t = tree.find(x => x.topic === topic);
    const known = new Set(tree.map(x => x.topic));
    mine = mistakesFor(subj.id).filter(m => isOther ? !known.has(m.topic) : m.topic === topic);
    const skills = t ? t.subtopics : [];
    // Official skills in order, then any other skill names, then "Skill not set".
    const extra = [...new Set(mine.map(m => m.subtopic).filter(x => x && !skills.includes(x)))];
    const groups = [
      ...skills.map(s => ({ name: s, skill: s, items: mine.filter(m => m.subtopic === s) })),
      ...extra.map(s => ({ name: `${s} (not an official skill)`, items: mine.filter(m => m.subtopic === s) })),
      { name: 'Skill not set', items: mine.filter(m => !m.subtopic) },
    ];
    const info = SAT_DOMAIN_INFO[topic];
    const open = mine.filter(isOpen), done = mine.filter(m => !isOpen(m)), due = mine.filter(isDue);

    const group = (items, mastered) => groups.map(g => {
      const list = items.filter(m => g.items.includes(m)).sort(byQuestion);
      if (!list.length) return '';
      return `<div class="skill-group">
        <h4><span class="skill-name">${esc(g.name)}</span><span class="skill-side">${mastered ? `${list.length} mastered` : plural(list.length, 'open mistake')}${g.skill && !mastered ? `<button class="linkish" data-practice="${esc(g.skill)}">Practice ›</button>` : ''}</span></h4>
        <div class="list">${list.map(row).join('')}</div>
      </div>`;
    }).join('');
    const empty = skills.filter(s => !mine.some(m => m.subtopic === s));
    const redoBtn = due.length ? `<button class="btn primary" data-redo="due">Redo ${plural(due.length, 'due question')}</button>`
      : open.length ? `<button class="btn" data-redo="open">Redo all ${open.length} again</button>` : '';

    const body = `
      <div class="domain-sheet-head"><p class="muted">${t ? `${esc(t.section)}${info ? ` · ${esc(info.share)} of the section, ${esc(info.questions)} questions` : ''} · ` : ''}${plural(open.length, 'open mistake')}${done.length ? `, ${done.length} mastered` : ''}</p>${redoBtn}</div>
      ${open.length ? group(open, false) : `<div class="empty"><p>${mine.length ? 'Everything here is mastered. 🎉' : 'No mistakes in this domain yet.'}</p></div>`}
      ${done.length ? `<h3 class="sub-title">Mastered</h3>${group(done, true)}` : ''}
      ${empty.length ? `<p class="muted small">No mistakes yet in: ${empty.map(s => `${esc(s)} <button class="linkish" data-practice="${esc(s)}">Practice ›</button>`).join(' · ')}</p>` : ''}
      <div class="actions"><button class="btn" data-add>Log a mistake here</button><span class="spacer"></span><button class="btn" data-close>Close</button></div>`;
    if (!dlg) return body;
    dlg.querySelector('.sheet-body').innerHTML = body;
    wire();
  };
  const wire = () => {
    dlg.querySelectorAll('[data-mid]').forEach(b => b.addEventListener('click', () => openMistakeDetail(subj, b.dataset.mid)));
    dlg.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id, null, isOther ? {} : { topic, subtopic: '' }));
    dlg.querySelectorAll('[data-practice]').forEach(b => b.addEventListener('click', () => openPractice(topic, b.dataset.practice)));
    dlg.querySelector('[data-redo]')?.addEventListener('click', e => {
      const which = e.currentTarget.dataset.redo === 'due' ? mine.filter(isDue) : mine.filter(isOpen);
      startRedo(inPageOrder(subj, which).map(m => m.id), { title: `Redo: ${title}` });
    });
  };
  const redraw = () => { if (!dlg.isConnected) return offChange(redraw); draw(); };
  dlg = openSheet({ title, wide: true, body: draw(), onMount: d => { dlg = d; wire(); } });
  dlg.classList.add('domain-sheet');
  onChange(redraw);
  dlg.addEventListener('close', () => offChange(redraw));
}

/** Where a question stands with Redo, as a chip. */
function redoChip(m) {
  if (!isOpen(m)) return '';
  const s = redoState(m);
  if (s.due) return `<span class="chip redo">${s.tries ? 'Redo due' : 'To redo'}</span>`;
  return `<span class="chip">${s.right ? `Redo 1 of 2 · from ${esc(fmtDate(s.next).replace(/ \d{4}$/, ''))}` : `Redo from ${esc(fmtDate(s.next).replace(/ \d{4}$/, ''))}`}</span>`;
}

function row(m) {
  const ph = photosFor(m.id)[0];
  const et = errorTypeById(m.errorType);
  return `<button class="row-card q-row" data-mid="${esc(m.id)}">
    ${ph ? `<span class="q-thumb" style="background-image:url('${photoURL(ph)}')"></span>` : '<span class="q-thumb none">No photo</span>'}
    <span class="row-main">
      <span class="row-title"><b>${esc(qLabel(m) || 'Question')}</b><span class="muted">${esc(shortSource(m) || 'No source')}</span></span>
      ${m.prompt ? `<span class="row-text">${esc(m.prompt)}</span>` : ''}
      <span class="chips">
        <span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || m.errorType)}</span>
        ${m.myAnswer || m.correctAnswer ? `<span class="chip ans">${m.myAnswer ? `You: ${esc(m.myAnswer)}` : ''}${m.myAnswer && m.correctAnswer ? ' → ' : ''}${m.correctAnswer ? `Answer: ${esc(m.correctAnswer)}` : ''}</span>` : ''}
        ${m.difficulty ? `<span class="chip">${esc(m.difficulty)}</span>` : ''}
        ${redoChip(m)}
      </span>
    </span>
    <span class="chev" aria-hidden="true">›</span>
  </button>`;
}

/* ---------- Practice a skill in the official Question Bank ---------- */

/** Which filters to choose in the SAT Suite Question Bank, as HTML. */
function practiceHTML(topic, skill, difficulty = '') {
  const t = topicsFor('sat').tree.find(x => x.topic === topic);
  const steps = [['Assessment', 'SAT'], t?.section && ['Test', t.section], topic && topic !== OTHER && ['Domain', topic], skill && ['Skill', skill]].filter(Boolean);
  return `
    <p>In the official <b>SAT Suite Question Bank</b>, choose:</p>
    <ol class="steps">${steps.map(([k, v]) => `<li>${esc(k)}: <b>${esc(v)}</b></li>`).join('')}</ol>
    <p class="muted small">Then search. ${difficulty ? `Start with <b>${esc(difficulty)}</b> questions, the difficulty of this one, then try harder ones.` : 'Work through Medium questions, then Hard ones: they matter most for a 1500+ score.'} Check each answer before the next, and log any you get wrong here.</p>
    <div><a class="btn primary" href="${esc(SAT_BANK_URL)}" target="_blank" rel="noopener">Open the Question Bank ↗</a></div>`;
}

export function openPractice(topic, skill) {
  openSheet({ title: `Practice: ${skill || topic}`, body: `${practiceHTML(topic, skill)}<div class="actions"><button class="btn" data-close>Close</button></div>` });
}

/* ---------- One question ---------- */
export function openMistakeDetail(subj, id) {
  let dlg;
  const get = () => state.mistakes.find(x => x.id === id);
  const draw = () => {
    const m = get();
    if (!m) return '';
    const et = errorTypeById(m.errorType);
    const photos = photosFor(m.id);
    const tip = SAT_TIPS[m.errorType];
    const rs = redoState(m);
    const words = wordsFor(m.id);
    const showWords = words.length || /words in context/i.test(m.subtopic || '');
    return `
      <div class="q-meta">
        <span>${esc([shortSource(m), m.topic, m.subtopic].filter(Boolean).join(' · ') || 'No source')}</span>
        <span class="chips">${m.difficulty ? `<span class="chip">${esc(m.difficulty)}</span>` : ''}${m.questionType ? `<span class="chip">${esc(m.questionType)}</span>` : ''}${isOpen(m) ? '' : '<span class="chip status-mastered">Mastered</span>'}</span>
      </div>
      <div class="answer-pair">
        <div class="ans-box mine"><span>Your answer</span><b>${esc(m.myAnswer || '—')}</b>${m.myAnswer ? '' : '<em>Not recorded</em>'}</div>
        <div class="ans-box right"><span>Correct answer</span><b>${esc(m.correctAnswer || '—')}</b>${m.correctAnswer ? '' : '<em>Not recorded</em>'}</div>
      </div>
      ${photos.length ? `<div class="shots">${photos.map(p => `<figure>
          <button type="button" class="shot" data-photo="${esc(photoURL(p))}" aria-label="Open screenshot full screen"><img src="${esc(photoURL(p))}" alt="${esc(p.caption || 'Screenshot')}" loading="lazy"></button>
          <figcaption>${esc(p.caption || 'Screenshot')} · tap to zoom</figcaption></figure>`).join('')}</div>`
        : '<p class="muted small">No screenshot yet. Tap <b>Edit</b> to add one.</p>'}
      ${m.prompt ? `<section class="q-part"><h4>The question</h4><p>${esc(m.prompt)}</p></section>` : ''}
      <section class="q-part wrong"><h4>What went wrong</h4>
        <p><span class="chip ${et?.group === 'knowledge' ? 'k' : 't'}">${esc(et?.label || m.errorType)}</span></p>
        <p>${m.myReason ? esc(m.myReason) : '<span class="muted">Not written yet.</span>'}</p></section>
      <section class="q-part improve"><h4>How to improve</h4>
        <p>${m.correctReasoning ? esc(m.correctReasoning) : '<span class="muted">Not written yet. Tap Edit to add the right method.</span>'}</p>
        ${tip ? `<p class="tip"><b>Habit:</b> ${esc(tip)}</p>` : ''}</section>
      <section class="q-part redo-part"><h4>Redo</h4>
        <p>${esc(redoProgressText(m))}</p>
        ${rs.tries ? `<div class="chips">${m.redos.map(r => `<span class="chip ${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'} ${esc(fmtDate(todayISO(new Date(r.at))))}${r.answer ? ` · ${esc(r.answer)}` : ''}</span>`).join('')}</div>` : ''}
        <div><button class="btn${rs.due ? ' primary' : ''}" data-redo>Redo this question</button></div></section>
      ${showWords ? `<section class="q-part words-part"><h4>Words from this question</h4>
        ${words.length ? `<ul class="plain">${words.map(w => `<li><b>${esc(w.word)}</b>${w.meaning ? `: ${esc(w.meaning)}` : ''}${w.known ? ' <span class="chip status-mastered">Known</span>' : ''}</li>`).join('')}</ul>` : '<p class="muted">Add the words you didn\'t know, so you can test yourself on them.</p>'}
        <div><button class="btn small" data-add-word>Add a word</button></div></section>` : ''}
      ${m.topic ? `<section class="q-part practice"><h4>Practice this skill</h4>${practiceHTML(m.topic, m.subtopic, m.difficulty)}</section>` : ''}
      <div class="actions">
        <button class="btn" data-edit>Edit</button>
        <span class="spacer"></span>
        <button class="btn ${isOpen(m) ? 'primary' : ''}" data-master>${isOpen(m) ? 'Mark as mastered' : 'Reopen'}</button>
      </div>`;
  };
  const wire = () => {
    dlg.querySelector('[data-edit]')?.addEventListener('click', () => openMistakeForm(subj.id, get()));
    dlg.querySelector('[data-redo]')?.addEventListener('click', () => startRedo([id], { title: 'Redo' }));
    dlg.querySelector('[data-add-word]')?.addEventListener('click', () => openWordForm(null, { mistakeId: id }));
    dlg.querySelector('[data-master]')?.addEventListener('click', async () => {
      const m = get(); if (!m) return;
      const mastered = isOpen(m);
      await save('mistakes', { ...m, status: mastered ? 'mastered' : 'open', masteredAt: mastered ? new Date().toISOString() : '', updatedAt: new Date().toISOString() });
      toast(mastered ? 'Marked as mastered' : 'Reopened');
    });
  };
  const titleOf = m => [qLabel(m), shortSource(m)].filter(Boolean).join(' · ') || 'Mistake';
  const redraw = () => {
    if (!dlg.isConnected) return offChange(redraw);
    const m = get();
    if (!m) { closeSheet(dlg); return; }          // deleted from the edit form
    const body = dlg.querySelector('.sheet-body');
    const y = body.scrollTop;                     // keep your place when it redraws
    dlg.querySelector('.sheet-head h2').textContent = titleOf(m);
    body.innerHTML = draw();
    body.scrollTop = y;
    wire();
  };
  dlg = openSheet({ title: titleOf(get()), wide: true, body: draw(), onMount: d => { dlg = d; wire(); } });
  dlg.classList.add('detail-sheet');
  onChange(redraw);
  dlg.addEventListener('close', () => offChange(redraw));
}
