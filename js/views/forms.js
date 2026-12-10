/**
 * forms.js — add/edit sheets for tests and mistakes.
 * Used by the quick-add button, the Overview test list and the Mistake log.
 */
import { ERROR_TYPES, STATUSES, SAT_DIFFICULTIES, subjectById } from '../config.js';
import { makeTest, makeMistake, todayISO, fmtDate, addDays } from '../model.js';
import { state, save, remove, topicsFor, testsFor } from '../store.js';
import { openPracticeForm } from './practice.js';
import { openSheet, closeSheet, field, input, textarea, select, formData, esc, toast, confirmBox } from '../ui.js';

/* ---------- Test form ---------- */

export function openTestForm(subjectId, existing = null, onSaved) {
  const subj = subjectById(subjectId);
  const t = existing || makeTest({ subject: subjectId });
  const isSat = subj.kind === 'sat';
  openSheet({
    title: existing ? 'Edit test' : `New ${subj.short} test`,
    body: `<form class="grid-form">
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
      // SAT: auto-fill total from the two sections.
      if (isSat) form.addEventListener('input', e => {
        if (['math', 'rw'].includes(e.target.name)) {
          const m = Number(form.math.value), r = Number(form.rw.value);
          if (m && r) form.score.value = m + r;
        }
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const d = formData(form);
        const rec = makeTest({ ...t, ...d, subject: subjectId,
          sections: isSat && (d.math || d.rw) ? { math: Number(d.math) || null, rw: Number(d.rw) || null } : null });
        await save('tests', rec);
        closeSheet(dlg); toast('Test saved');
        onSaved && onSaved(rec);
      });
      dlg.querySelector('[data-del]')?.addEventListener('click', async () => {
        const n = state.mistakes.filter(m => m.testId === t.id).length;
        if (!await confirmBox(`Delete "${t.name}"?${n ? ` Its ${n} mistake(s) will be kept but unlinked.` : ''}`)) return;
        for (const m of state.mistakes.filter(m => m.testId === t.id)) await save('mistakes', { ...m, testId: '' });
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
