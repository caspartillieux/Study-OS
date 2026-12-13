/**
 * satwords.js — the SAT word list (for Words in Context questions).
 *
 *  - A card on the SAT page: how many words, how many still to learn.
 *  - "See all": every word with its meaning and example, linked to the
 *    question it came from; add, edit and delete.
 *  - "Test yourself": flashcards. A word is known after "I knew it" twice
 *    in a row; "Didn't know" starts it again.
 *
 * Words are saved with the settings (settings.satWords) and go into backups.
 */
import { state, satWords, setSetting, onChange, offChange } from '../store.js?v=202612131730';
import { makeWord } from '../model.js?v=202612131730';
import { esc, openSheet, closeSheet, field, input, textarea, formData, toast, confirmBox } from '../ui.js?v=202612131730';

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const KNOWN_AFTER = 2;
const byWord = (a, b) => a.word.localeCompare(b.word, undefined, { sensitivity: 'base' });

async function saveWords(list) { await setSetting('satWords', list); }
export const wordsFor = mistakeId => satWords().filter(w => w.mistakeId === mistakeId).sort(byWord);

/** Where a word came from, e.g. "Q4 · Practice test 8 · R&W module 2". */
function fromLabel(w) {
  const m = w.mistakeId && state.mistakes.find(x => x.id === w.mistakeId);
  if (!m) return '';
  const s = (m.source || '').replace(/\s*\([^)]*\)/g, '').replace(/^Bluebook practice test/i, 'Practice test').replace(/Reading and Writing/i, 'R&W').replace(/,\s*/g, ' · ');
  return [m.questionNumber ? `Q${m.questionNumber}` : '', s].filter(Boolean).join(' · ');
}

/* ---------- The card on the SAT page ---------- */
export function renderWordsCard(root, subj, { openMistake } = {}) {
  const ws = satWords();
  const learning = ws.filter(w => !w.known).length;
  root.innerHTML = `
    <div class="card-head"><h3>Word list</h3><span class="muted">${ws.length ? `${plural(ws.length, 'word')} · ${learning ? `${learning} to learn` : 'all known'}` : 'no words yet'}</span></div>
    <p class="muted small">Words from Words in Context questions, and any others you want to learn. Test yourself until you know each one.</p>
    <div class="btn-row">
      ${ws.length ? '<button class="btn primary" data-w-test>Test yourself</button><button class="btn" data-w-all>See all words</button>' : ''}
      <button class="btn" data-w-add>Add a word</button>
    </div>`;
  root.querySelector('[data-w-test]')?.addEventListener('click', () => testWords());
  root.querySelector('[data-w-all]')?.addEventListener('click', () => openWordList({ openMistake }));
  root.querySelector('[data-w-add]').addEventListener('click', () => openWordForm());
}

/* ---------- Every word ---------- */
export function openWordList({ openMistake } = {}) {
  let dlg;
  const draw = () => {
    const ws = satWords().slice().sort((a, b) => (a.known - b.known) || byWord(a, b));
    return `
      <div class="actions"><button class="btn" data-w-add>Add a word</button><span class="spacer"></span>${ws.length ? '<button class="btn primary" data-w-test>Test yourself</button>' : ''}</div>
      ${ws.length ? `<div class="list">${ws.map(w => `
        <div class="word-row">
          <div class="word-main">
            <div class="word-title"><b>${esc(w.word)}</b>${w.known ? '<span class="chip status-mastered">Known</span>' : '<span class="chip">Learning</span>'}</div>
            <div>${w.meaning ? esc(w.meaning) : '<span class="muted">No meaning yet. Tap Edit to add it.</span>'}</div>
            ${w.example ? `<div class="word-ex">“${esc(w.example)}”</div>` : ''}
            ${fromLabel(w) ? `<button class="linkish" data-w-from="${esc(w.mistakeId)}">From ${esc(fromLabel(w))} ›</button>` : ''}
          </div>
          <button class="btn small" data-w-edit="${esc(w.id)}">Edit</button>
        </div>`).join('')}</div>`
        : '<div class="empty"><p>No words yet.</p><p class="muted">Add the words you didn\'t know from Words in Context questions.</p></div>'}`;
  };
  const wire = () => {
    dlg.querySelector('[data-w-add]').addEventListener('click', () => openWordForm());
    dlg.querySelector('[data-w-test]')?.addEventListener('click', () => testWords());
    dlg.querySelectorAll('[data-w-edit]').forEach(b => b.addEventListener('click', () => openWordForm(satWords().find(w => w.id === b.dataset.wEdit))));
    dlg.querySelectorAll('[data-w-from]').forEach(b => b.addEventListener('click', () => openMistake && openMistake(b.dataset.wFrom)));
  };
  const redraw = () => { if (!dlg.isConnected) return offChange(redraw); dlg.querySelector('.sheet-body').innerHTML = draw(); wire(); };
  dlg = openSheet({ title: 'Word list', wide: true, body: draw(), onMount: d => { dlg = d; wire(); } });
  dlg.classList.add('words-sheet');
  onChange(redraw);
  dlg.addEventListener('close', () => offChange(redraw));
}

/* ---------- Add or edit one word ---------- */
export function openWordForm(existing = null, preset = {}) {
  const w = existing || makeWord(preset);
  openSheet({
    title: existing ? 'Edit word' : 'Add a word',
    body: `<form class="grid-form">
      ${field('Word', input('word', w.word, 'required autocomplete="off" autocapitalize="off" placeholder="e.g. ubiquitous"'), { full: true })}
      ${field('Meaning', textarea('meaning', w.meaning, 'rows="2" placeholder="e.g. to reject firmly; refuse to accept"'), { full: true })}
      ${field('Example (optional)', textarea('example', w.example, 'rows="2" placeholder="A sentence that uses it"'), { full: true })}
      ${existing ? `<label class="check full"><input type="checkbox" name="known" ${w.known ? 'checked' : ''}> I know this word</label>` : ''}
      <div class="actions full">
        ${existing ? '<button type="button" class="btn danger ghost" data-del>Delete</button>' : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Save</button>
      </div>
    </form>`,
    onMount: dlg => {
      const form = dlg.querySelector('form');
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const d = formData(form);
        const word = d.word.trim();
        if (!word) return;
        const list = satWords();
        const same = list.find(x => x.word.toLowerCase() === word.toLowerCase() && x.id !== w.id);
        if (same) { toast(`"${same.word}" is already in your list`); return; }
        const known = existing ? !!form.known?.checked : false;
        const rec = makeWord({ ...w, word, meaning: d.meaning, example: d.example, known,
          streak: known === w.known ? w.streak : (known ? KNOWN_AFTER : 0) });
        await saveWords(existing ? list.map(x => (x.id === w.id ? rec : x)) : [...list, rec]);
        closeSheet(dlg);
        toast(existing ? 'Word saved' : `Added "${word}"`);
      });
      dlg.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmBox(`Delete "${w.word}" from your word list?`)) return;
        await saveWords(satWords().filter(x => x.id !== w.id));
        closeSheet(dlg); toast('Word deleted');
      });
    },
  });
}

/* ---------- Test yourself (flashcards) ---------- */
export function testWords() {
  const all = satWords();
  if (!all.length) return toast('Add some words first');
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const learning = all.filter(w => !w.known);
  const deck = shuffle((learning.length ? learning : all).map(w => w.id));
  let i = 0, shown = false, knew = 0, done = false;
  let dlg;
  const cur = () => satWords().find(w => w.id === deck[i]);

  const draw = () => {
    const head = dlg.querySelector('.sheet-head h2');
    const body = dlg.querySelector('.sheet-body');
    const w = cur();
    if (done || !w) {
      head.textContent = 'Word test: done';
      const left = satWords().filter(x => !x.known).length;
      const tested = Math.min(i, deck.length);
      body.innerHTML = `<div class="redo-done"><p class="lead">${tested ? `You knew <b>${knew} of ${tested}</b>.` : 'No words tested.'}</p>
        <p class="muted">${left ? `${plural(left, 'word')} still to learn. A word counts as known after you know it ${KNOWN_AFTER} times in a row.` : 'You know every word in your list. 🎉'}</p>
        <div class="actions"><button class="btn primary" data-close>Done</button></div></div>`;
      return;
    }
    head.textContent = `Word test · ${i + 1} of ${deck.length}`;
    body.innerHTML = `
      <div class="flashcard${shown ? ' shown' : ''}">
        <div class="fc-word">${esc(w.word)}</div>
        ${shown ? `<div class="fc-meaning">${w.meaning ? esc(w.meaning) : '<span class="muted">No meaning saved yet.</span>'}</div>
          ${w.example ? `<div class="word-ex">“${esc(w.example)}”</div>` : ''}
          ${fromLabel(w) ? `<div class="muted small">From ${esc(fromLabel(w))}</div>` : ''}`
        : '<p class="muted">Say what it means, then check.</p>'}
      </div>
      <div class="actions">${shown
        ? '<button class="btn" data-fc="no">Didn\'t know</button><span class="spacer"></span><button class="btn primary" data-fc="yes">I knew it</button>'
        : '<button class="btn ghost" data-fc-stop>Stop</button><span class="spacer"></span><button class="btn primary" data-fc-show>Show meaning</button>'}</div>`;
  };

  dlg = openSheet({ title: 'Word test', body: '', onMount: d => d.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.closest('.sheet-head')) return;
    if (b.hasAttribute('data-fc-show')) { shown = true; return draw(); }
    if (b.hasAttribute('data-fc-stop')) { done = true; return draw(); }
    if (b.dataset.fc) {
      const w = cur(); const yes = b.dataset.fc === 'yes';
      if (yes) knew++;
      const streak = yes ? (w.streak || 0) + 1 : 0;
      await saveWords(satWords().map(x => (x.id === w.id ? { ...x, streak, known: streak >= KNOWN_AFTER } : x)));
      i++; shown = false;
      if (i >= deck.length) done = true;
      draw();
    }
  }) });
  dlg.classList.add('word-test');
  draw();
}
