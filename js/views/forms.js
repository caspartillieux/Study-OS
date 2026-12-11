/**
 * forms.js — add/edit sheets for tests and mistakes.
 * Used by the quick-add button, the Overview test list and the Mistake log.
 */
import { ERROR_TYPES, STATUSES, SAT_DIFFICULTIES, subjectById } from '../config.js?v=202612111930';
import { makeTest, makeMistake, todayISO, fmtDate, addDays } from '../model.js?v=202612111930';
import { state, save, remove, topicsFor, testsFor } from '../store.js?v=202612111930';
import { openPracticeForm } from './practice.js?v=202612111930';
import { photoPicker } from './photostrip.js?v=202612111930';
import { readText, findScores } from '../photos.js?v=202612111930';
import { openSheet, closeSheet, field, input, textarea, select, formData, esc, toast, confirmBox } from '../ui.js?v=202612111930';

/* ---------- Test form ---------- */

/**
 * Add/edit a test. `opts.pickPhoto`: open the photo picker straight away
 * (the "Add test from photo" shortcut). Photos are read on-device and the
 * numbers found are offered as tap-to-fill suggestions.
 */
export function openTestForm(subjectId, existing = null, onSaved, opts = {}) {
  const subj = subjectById(subjectId);
  const t = existing || makeTest({ subject: subjectId });
  const isSat = subj.kind === 'sat';
  openSheet({
    title: existing ? 'Edit test' : `New ${subj.short} test`,
    wide: true,
    body: `<form class="grid-form">
      <div class="field full"><span class="label">Photos of the paper or score report</span>
        <div data-photos></div>
        <div class="ocr" data-ocr hidden></div>
      </div>
      ${field('Name', input('name', t.name, `required placeholder="${isSat ? 'e.g. Bluebook Practice Test 4' : 'e.g. Nov 2026 Bio Paper 1'}"`), { full: true })}
      ${field('Date', input('date', t.date, 'type="date" required'))}
      ${field(isSat ? 'Total score' : 'Score', input('score', t.score ?? '', 'type="number" inputmode="decimal" step="any"'))}
      ${field(isSat ? 'Out of' : 'Max score', input('maxScore', t.maxScore ?? (isSat ? 1600 : ''), 'type="number" inputmode="decimal" step="any"'))}
      ${isSat
        ? field('Math', input('math', t.sections?.math ?? '', 'type="number" inputmode="numeric" placeholder="200–800"'))
          + field('Reading & Writing', input('rw', t.sections?.rw ?? '', 'type="number" inputmode="numeric" placeholder="200–800"'))
        : field('Grade (optional)', input('grade', t.grade, 'inputmode="numeric" placeholder="1–7"'))}
      ${field('Notes', textarea('notes', t.notes, 'rows="3"'), { full: true })}
      <div class="actions full">
        ${existing ? '<button type="button" class="btn danger ghost" data-del>Delete</button>' : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Save</button>
      </div>
    </form>`,
    onMount: dlg => {
      const form = dlg.querySelector('form');
      const ocrBox = dlg.querySelector('[data-ocr]');
      // SAT: auto-fill total from the two sections.
      const sumSat = () => { const m = Number(form.math.value), r = Number(form.rw.value); if (m && r) form.score.value = m + r; };
      if (isSat) form.addEventListener('input', e => { if (['math', 'rw'].includes(e.target.name)) sumSat(); });

      /** Fill fields from a suggestion; briefly highlight what changed. */
      const fill = f => {
        const set = (name, v) => { if (form[name] && v != null) { form[name].value = v; form[name].classList.add('filled'); setTimeout(() => form[name].classList.remove('filled'), 1200); } };
        if (f.percent != null) {
          const max = Number(form.maxScore.value);
          if (max) set('score', Math.round(max * f.percent) / 100); else { set('score', f.percent); set('maxScore', 100); }
        }
        set('score', f.score); set('maxScore', f.maxScore); set('grade', f.grade); set('math', f.math); set('rw', f.rw);
        if (isSat && (f.math || f.rw)) sumSat();
      };

      let reading = false;
      const runOCR = async blob => {
        if (reading || !blob) return;
        reading = true;
        ocrBox.hidden = false;
        ocrBox.innerHTML = `<div class="ocr-status"><span class="spinner"></span><span data-msg>Reading photo…</span></div><div class="bar"><span data-bar></span></div>`;
        try {
          const text = await readText(blob, (p, msg) => {
            const b = ocrBox.querySelector('[data-bar]'); if (b) b.style.width = `${Math.round(p * 100)}%`;
            const m = ocrBox.querySelector('[data-msg]'); if (m) m.textContent = msg;
          });
          const found = findScores(text, subj.kind);
          // Pre-fill empty fields with the best guess; everything stays editable.
          if (found[0] && !form.score.value) fill(found[0].fields);
          if (isSat) found.slice(1).forEach(f => { if ((f.fields.math && !form.math.value) || (f.fields.rw && !form.rw.value)) fill(f.fields); });
          ocrBox.innerHTML = found.length
            ? `<span class="muted small">Found in photo. Tap to use, and check before saving:</span>
               <div class="chips">${found.map((f, i) => `<button type="button" class="chip pick" data-i="${i}">${esc(f.label)}</button>`).join('')}</div>`
            : `<span class="muted small">Couldn't spot a score in that photo. Type it in, or try a closer, flatter photo of the front page.</span>`;
          ocrBox.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => fill(found[Number(b.dataset.i)].fields)));
        } catch (err) {
          ocrBox.innerHTML = `<span class="muted small">Text reading isn't available right now (${esc(err.message)}). The photo is still saved with the test.</span>`;
        } finally { reading = false; }
      };

      const photos = photoPicker(dlg.querySelector('[data-photos]'), {
        ownerId: existing ? t.id : null, ownerType: 'test', subject: subjectId,
        onAdd: blob => runOCR(blob),
      });
      if (opts.pickPhoto) dlg.querySelector('[data-photos] input[type=file]').click();

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const d = formData(form);
        const rec = makeTest({ ...t, ...d, subject: subjectId,
          sections: isSat && (d.math || d.rw) ? { math: Number(d.math) || null, rw: Number(d.rw) || null } : null });
        await save('tests', rec);
        await photos.commit(rec.id);
        closeSheet(dlg); toast('Test saved');
        onSaved && onSaved(rec);
      });
      dlg.querySelector('[data-del]')?.addEventListener('click', async () => {
        const n = state.mistakes.filter(m => m.testId === t.id).length;
        if (!await confirmBox(`Delete "${t.name}"?${n ? ` Its ${n} mistake(s) will be kept but unlinked.` : ''} Its photos will be deleted.`)) return;
        for (const m of state.mistakes.filter(m => m.testId === t.id)) await save('mistakes', { ...m, testId: '' });
        for (const ph of state.photos.filter(p => p.ownerId === t.id)) await remove('photos', ph.id);
        await remove('tests', t.id);
        closeSheet(dlg); toast('Test deleted');
      });
    },
  });
}

/* ---------- Mistake form ---------- */

/** Options for the combined topic picker: grouped by topic, value "topic||subtopic". */
function topicOptions(subjectId) {
  return topicsFor(subjectId).tree.map(t => ({
    group: t.topic + (t.section ? ` (${t.section === 'Math' ? 'Math' : 'R&W'})` : ''),
    options: [{ value: `${t.topic}||`, label: `${t.topic} (general)` },
      ...t.subtopics.map(s => ({ value: `${t.topic}||${s}`, label: s }))],
  }));
}

/**
 * Add or edit a mistake. `preset` pre-fills fields (used by "Save & add another").
 */
export function openMistakeForm(subjectId, existing = null, preset = {}) {
  const subj = subjectById(subjectId);
  const isSat = subj.kind === 'sat';
  const m = existing || makeMistake({ subject: subjectId, ...preset });
  const tests = testsFor(subjectId).slice().reverse();
  const topicVal = m.topic ? `${m.topic}||${m.subtopic}` : '';
  const topicOpts = topicOptions(subjectId);
  // If an old/imported topic isn't in the list any more, keep it selectable.
  const known = topicOpts.some(g => g.options.some(o => o.value === topicVal));
  if (topicVal && !known) topicOpts.unshift({ value: topicVal, label: `${m.topic} → ${m.subtopic} (not in list)` });

  openSheet({
    title: existing ? 'Edit mistake' : `Log a ${subj.short} mistake`,
    wide: true,
    body: `<form class="grid-form">
      ${field('Test', select('testId', [{ value: '', label: '— No test —' }, ...tests.map(t => ({ value: t.id, label: `${t.name} · ${fmtDate(t.date)}` })), { value: '__new', label: '+ New test…' }], m.testId))}
      ${field('Question no.', input('questionNumber', m.questionNumber, 'placeholder="e.g. 14b"'))}
      <div class="field pair">
        ${field('Marks lost', input('marksLost', m.marksLost ?? '', 'type="number" inputmode="decimal" step="any" min="0" required'))}
        ${field('of', input('marksAvailable', m.marksAvailable ?? '', 'type="number" inputmode="decimal" step="any" min="0" required'))}
      </div>
      ${field(isSat ? 'Domain → Skill' : 'Topic → Subtopic', select('topicPair', [{ value: '', label: 'Choose…' }, ...topicOpts], topicVal, 'required'), { full: !isSat })}
      ${isSat ? field('Difficulty', select('difficulty', ['', ...SAT_DIFFICULTIES].map(d => ({ value: d, label: d || '—' })), m.difficulty)) : ''}
      ${field('Question type', select('questionType', ['', ...subj.questionTypes].map(q => ({ value: q, label: q || '—' })), m.questionType))}
      ${field('Error type', select('errorType', ERROR_TYPES.map(e => ({ value: e.id, label: e.label })), m.errorType))}
      <div class="field full"><span class="label">Photo of the question (shown in the retest quiz)</span><div data-photos></div></div>
      ${field('Question / prompt', textarea('prompt', m.prompt, 'rows="2" placeholder="Paraphrase the question, or e.g. \'P1 Q14 — see paper\'. Shown first in the retest quiz."'), { full: true })}
      ${field('My reason (why I lost the marks)', textarea('myReason', m.myReason, 'rows="2"'), { full: true })}
      ${field('Correct reasoning', textarea('correctReasoning', m.correctReasoning, 'rows="3" placeholder="What the mark scheme wanted / the right method."'), { full: true })}
      ${field('Status', select('status', STATUSES.map(s => ({ value: s.id, label: s.label })), m.status))}
      ${field('Next retest', input('nextRetest', m.nextRetest, 'type="date"'))}
      ${existing && m.retestHistory.length ? `<div class="field full"><span class="label">Retest history</span>
        <div class="chips">${m.retestHistory.map(h => `<span class="chip ${h.result === 'got' ? 'ok' : 'bad'}">${esc(fmtDate(h.date))} · ${h.result === 'got' ? 'Got it' : 'Missed'}</span>`).join('')}</div></div>` : ''}
      ${existing ? `<div class="field full"><span class="label">Practice items</span>
        <div class="chips">${state.practiceItems.filter(p => p.mistakeId === m.id).map(p => `<span class="chip ${p.done ? 'ok' : ''}">${p.done ? '✓ ' : ''}${esc(p.title)}</span>`).join('') || '<span class="muted small">None yet</span>'}
        <button type="button" class="btn small" data-add-practice>+ Add practice item</button></div></div>` : ''}
      <div class="actions full">
        ${existing ? '<button type="button" class="btn danger ghost" data-del>Delete</button>' : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-close>Cancel</button>
        ${existing ? '' : '<button type="submit" class="btn" data-again>Save &amp; add another</button>'}
        <button type="submit" class="btn primary">Save</button>
      </div>
    </form>`,
    onMount: dlg => {
      const form = dlg.querySelector('form');
      const photos = photoPicker(dlg.querySelector('[data-photos]'), { ownerId: existing ? m.id : null, ownerType: 'mistake', subject: subjectId });
      let again = false;
      dlg.querySelector('[data-again]')?.addEventListener('click', () => { again = true; });

      // "+ New test…" opens the test form, then comes back with it selected.
      form.testId.addEventListener('change', () => {
        if (form.testId.value !== '__new') return;
        const draft = { ...m, ...readMistake(form) , testId: '' };
        closeSheet(dlg);
        openTestForm(subjectId, null, t => openMistakeForm(subjectId, existing, { ...draft, testId: t.id }));
      });

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const d = readMistake(form);
        // Changing status to "open" by hand restarts the retest cycle.
        if (d.status !== m.status && d.status === 'open') { d.streak = 0; if (!d.nextRetest) d.nextRetest = addDays(todayISO(), 3); }
        const rec = makeMistake({ ...m, ...d, subject: subjectId });
        await save('mistakes', rec);
        await photos.commit(rec.id);
        closeSheet(dlg);
        toast(existing ? 'Mistake updated' : 'Mistake logged');
        if (again) openMistakeForm(subjectId, null, { testId: rec.testId, topic: rec.topic, subtopic: rec.subtopic, questionType: rec.questionType, marksAvailable: rec.marksAvailable });
      });

      dlg.querySelector('[data-add-practice]')?.addEventListener('click', () => {
        closeSheet(dlg);
        openPracticeForm(subj, null, { mistakeId: m.id, topic: m.topic, subtopic: m.subtopic, difficulty: m.difficulty });
      });

      dlg.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmBox('Delete this mistake? Its practice items will be kept as topic-level items.')) return;
        for (const p of state.practiceItems.filter(p => p.mistakeId === m.id)) await save('practiceItems', { ...p, mistakeId: '' });
        for (const ph of state.photos.filter(p => p.ownerId === m.id)) await remove('photos', ph.id);
        await remove('mistakes', m.id);
        closeSheet(dlg); toast('Mistake deleted');
      });
    },
  });
}

function readMistake(form) {
  const d = formData(form);
  const [topic, subtopic] = (d.topicPair || '||').split('||');
  delete d.topicPair;
  if (d.testId === '__new') d.testId = '';
  return { ...d, topic, subtopic };
}
