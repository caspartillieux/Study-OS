/**
 * satmistakes.js — the SAT "Mistakes" area.
 *
 *   Page:     Reading and Writing, then Math. One box per official College
 *             Board domain, with its number of open mistakes.
 *   Box  →    a sheet listing the domain's questions, grouped by official
 *             skill (open first, mastered underneath).
 *   Question → a sheet with the screenshots, your answer and the correct
 *             one, what went wrong, and how to improve.
 *
 * Open sheets redraw themselves when data changes (e.g. after an edit or
 * "Mark as mastered"), and stop listening once closed.
 */
import { SAT_SECTIONS, SAT_DOMAIN_INFO, SAT_TIPS, errorTypeById } from '../config.js?v=202612131653';
import { mistakesFor, topicsFor, photosFor, testById, save, onChange, offChange, state } from '../store.js?v=202612131653';
import { photoURL } from '../photos.js?v=202612131653';
import { esc, openSheet, closeSheet, toast } from '../ui.js?v=202612131653';
import { openMistakeForm } from './forms.js?v=202612131653';

const OTHER = '__other';
const isOpen = m => m.status !== 'mastered';
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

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

/* ---------- The page section ---------- */
export function renderSatMistakes(root, subj) {
  const ms = mistakesFor(subj.id);
  const sections = domainsBySection(subj);
  const known = new Set(Object.values(sections).flat().map(t => t.topic));
  const others = ms.filter(m => !known.has(m.topic));

  const box = (key, name, mine) => {
    const open = mine.filter(isOpen).length, done = mine.length - open;
    const info = SAT_DOMAIN_INFO[key];
    return `<button class="domain-box${open ? '' : ' clear'}" data-domain="${esc(key)}">
      <span class="domain-name">${esc(name)}</span>
      <span class="domain-count"><b>${open}</b><span>${open === 1 ? 'open mistake' : 'open mistakes'}</span></span>
      <span class="domain-foot">${done ? `<span class="chip status-mastered">${done} mastered</span>` : ''}${info ? `<span class="muted">${esc(info.share)} of the section</span>` : ''}</span>
    </button>`;
  };

  root.innerHTML = `
    <div class="card-head mistakes-head"><p class="muted">Tap a box to see its questions, grouped by skill.</p><button class="btn primary" data-add>Log mistake</button></div>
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
    ${ms.length ? '' : `<div class="empty"><p>No SAT mistakes yet.</p><p class="muted">Tap <b>Log mistake</b>, or paste JSON from Claude in Settings.</p></div>`}`;

  root.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id));
  root.querySelectorAll('[data-domain]').forEach(b => b.addEventListener('click', () => openDomain(subj, b.dataset.domain)));
}

/* ---------- A domain: its questions, grouped by skill ---------- */
export function openDomain(subj, topic) {
  const isOther = topic === OTHER;
  const title = isOther ? 'No domain' : topic;
  let dlg;
  const draw = () => {
    const tree = topicsFor(subj.id).tree;
    const t = tree.find(x => x.topic === topic);
    const known = new Set(tree.map(x => x.topic));
    const mine = mistakesFor(subj.id).filter(m => isOther ? !known.has(m.topic) : m.topic === topic);
    const skills = t ? t.subtopics : [];
    // Official skills in order, then any other skill names, then "Skill not set".
    const extra = [...new Set(mine.map(m => m.subtopic).filter(x => x && !skills.includes(x)))];
    const groups = [
      ...skills.map(s => ({ name: s, items: mine.filter(m => m.subtopic === s) })),
      ...extra.map(s => ({ name: `${s} (not an official skill)`, items: mine.filter(m => m.subtopic === s) })),
      { name: 'Skill not set', items: mine.filter(m => !m.subtopic) },
    ];
    const info = SAT_DOMAIN_INFO[topic];
    const open = mine.filter(isOpen), done = mine.filter(m => !isOpen(m));

    const group = (items, mastered) => groups.map(g => {
      const list = items.filter(m => g.items.includes(m)).sort(byQuestion);
      if (!list.length) return '';
      return `<div class="skill-group">
        <h4>${esc(g.name)}<span>${mastered ? `${list.length} mastered` : plural(list.length, 'open mistake')}</span></h4>
        <div class="list">${list.map(row).join('')}</div>
      </div>`;
    }).join('');
    const empty = skills.filter(s => !mine.some(m => m.subtopic === s));

    const body = `
      <p class="muted">${t ? `${esc(t.section)}${info ? ` · ${esc(info.share)} of the section, ${esc(info.questions)} questions` : ''} · ` : ''}${plural(open.length, 'open mistake')}${done.length ? `, ${done.length} mastered` : ''}</p>
      ${open.length ? group(open, false) : `<div class="empty"><p>${mine.length ? 'Everything here is mastered. 🎉' : 'No mistakes in this domain yet.'}</p></div>`}
      ${done.length ? `<h3 class="sub-title">Mastered</h3>${group(done, true)}` : ''}
      ${empty.length ? `<p class="muted small">No mistakes yet in: ${empty.map(esc).join(' · ')}</p>` : ''}
      <div class="actions"><button class="btn" data-add>Log a mistake here</button><span class="spacer"></span><button class="btn" data-close>Close</button></div>`;
    if (!dlg) return body;
    dlg.querySelector('.sheet-body').innerHTML = body;
    wire();
  };
  const wire = () => {
    dlg.querySelectorAll('[data-mid]').forEach(b => b.addEventListener('click', () => openMistakeDetail(subj, b.dataset.mid)));
    dlg.querySelector('[data-add]').addEventListener('click', () => openMistakeForm(subj.id, null, isOther ? {} : { topic, subtopic: '' }));
  };
  const redraw = () => { if (!dlg.isConnected) return offChange(redraw); draw(); };
  dlg = openSheet({ title, wide: true, body: draw(), onMount: d => { dlg = d; wire(); } });
  dlg.classList.add('domain-sheet');
  onChange(redraw);
  dlg.addEventListener('close', () => offChange(redraw));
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
      </span>
    </span>
    <span class="chev" aria-hidden="true">›</span>
  </button>`;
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
      <div class="actions">
        <button class="btn" data-edit>Edit</button>
        <span class="spacer"></span>
        <button class="btn ${isOpen(m) ? 'primary' : ''}" data-master>${isOpen(m) ? 'Mark as mastered' : 'Reopen'}</button>
      </div>`;
  };
  const wire = () => {
    dlg.querySelector('[data-edit]')?.addEventListener('click', () => openMistakeForm(subj.id, get()));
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
    dlg.querySelector('.sheet-head h2').textContent = titleOf(m);
    dlg.querySelector('.sheet-body').innerHTML = draw();
    wire();
  };
  dlg = openSheet({ title: titleOf(get()), wide: true, body: draw(), onMount: d => { dlg = d; wire(); } });
  dlg.classList.add('detail-sheet');
  onChange(redraw);
  dlg.addEventListener('close', () => offChange(redraw));
}
