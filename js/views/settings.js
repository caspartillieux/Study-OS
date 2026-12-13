/**
 * settings.js — exam dates and deadlines, grades and targets, Claude chat
 * key, backup (export / import file / paste JSON), Claude instructions,
 * editable topic lists, and reset.
 */
import { enabledSubjects, DEFAULT_EXAMS } from '../config.js?v=202612131730';
import { todayISO, daysBetween, fmtDate, isValidISO } from '../model.js?v=202612131730';
import { state, setSetting, setSettings, topicsFor, hasAnyData, emit, gradesFor, withDefaultExams } from '../store.js?v=202612131730';
import { db, STORES } from '../db.js?v=202612131730';
import { esc, toast, confirmBox, openSheet } from '../ui.js?v=202612131730';
import { extractJSON, validatePayload, commitImport, exportBackup, FIELD_LABELS } from '../importexport.js?v=202612131730';
import { claudeInstructions } from '../claudePrompt.js?v=202612131730';
import { getKey, saveKeyFromInput } from './chat.js?v=202612131730';

export function countdownText(dateISO) {
  if (!isValidISO(dateISO)) return 'Date not set';
  const d = daysBetween(todayISO(), dateISO);
  if (d < 0) return 'Done';
  if (d === 0) return 'Today';
  return `${d} day${d === 1 ? '' : 's'}${d > 13 ? ` · ${Math.floor(d / 7)} weeks` : ''}`;
}

export function renderSettings(root) {
  // Only deadlines for subjects that are switched on (plus any you added yourself).
  const used = new Set(enabledSubjects().map(s => s.exam));
  const exams = state.settings.exams.filter(e => used.has(e.id) || !DEFAULT_EXAMS.some(d => d.id === e.id));
  const last = state.settings.lastExportAt;
  const subs = enabledSubjects();

  root.innerHTML = `
    <section class="card">
      <h3>Exam dates</h3>
      <div class="exam-list">
        ${exams.map(e => `<div class="exam-row">
          <div><div class="row-title">${esc(e.label)}</div><div class="countdown">${esc(countdownText(e.date))}</div></div>
          <input type="date" data-exam="${esc(e.id)}" value="${esc(e.date)}" aria-label="${esc(e.label)} date">
        </div>`).join('')}
      </div>
      <p class="muted small">The IB date is the usual start of the May session: change it when your school publishes the timetable. The SAT date is the 6 March 2027 test: change it if you book a different date.</p>
    </section>

    <section class="card">
      <h3>Grades and targets</h3>
      <p class="muted small">Shown at the top of each subject page (you can also tap <b>Edit</b> there) and given to Claude. IB subjects use 1–7.</p>
      <div class="grade-grid">
        <span class="label">Subject</span><span class="label">Current</span><span class="label">Target</span>
        ${subs.map(s => {
          const g = gradesFor(s);
          return `<span class="grade-name">${esc(s.name)}</span>
            <input data-grade-cur="${esc(s.id)}" value="${esc(g.current)}" placeholder="${esc(s.gradeHint || '1–7')}" autocomplete="off" aria-label="${esc(s.name)}: ${esc(s.baseline?.label || 'current grade')}">
            <input data-grade-tgt="${esc(s.id)}" value="${esc(g.target)}" placeholder="${esc(s.gradeHint || '1–7')}" autocomplete="off" aria-label="${esc(s.name)}: target">`;
        }).join('')}
      </div>
      <div class="btn-row"><button class="btn primary" data-save-grades>Save grades</button></div>
    </section>

    <section class="card">
      <div class="card-head"><h3>Claude chat</h3>${getKey() ? '<span class="chip ok">key saved</span>' : '<span class="chip">using claude.ai</span>'}</div>
      <p class="muted">The <b>Ask Claude</b> button knows the course, your grade, tests, weak spots and every open mistake (question, your reason, the correct reasoning) for the subject you're on. Photos aren't sent.</p>
      <ul class="muted small plain">
        <li><b>Without a key (free):</b> Send opens Claude (the Claude app if it's on this iPad, otherwise claude.ai) with your question and your data, using your normal Claude account. Everything is also copied, so if Claude's message box arrives empty, tap it and choose Paste.</li>
        <li><b>With an API key:</b> answers appear inside Study Hub. Each question costs about 3–10p, paid to Anthropic from your own account. Get a key at console.anthropic.com → API keys, and set a low monthly spend limit there.</li>
      </ul>
      <p class="muted small">The key is saved only on this iPad (not in backups) and is sent only to Anthropic. Anyone using this iPad could use it, so don't share the device, and remove the key if you stop using it.</p>
      <div class="key-row">
        <input type="password" data-key placeholder="${getKey() ? '•••••••• saved' : 'sk-ant-…'}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Anthropic API key">
        <button class="btn primary" data-save-key>Save key</button>
        ${getKey() ? '<button class="btn ghost" data-del-key>Remove</button>' : ''}
      </div>
    </section>

    <section class="card">
      <h3>Backup</h3>
      <p class="muted">Your data lives only on this iPad. Export a backup at least once a week and keep it in Files or iCloud Drive.
        Last export: <b>${last ? esc(fmtDate(last.slice(0, 10))) : 'never'}</b>.</p>
      <div class="btn-row">
        <button class="btn primary" data-export>Export backup (.json)</button>
        <label class="btn">Import file…<input type="file" class="vh" accept=".json,.txt,.md,application/json,text/plain,text/markdown" data-file></label>
      </div>
    </section>

    <section class="card">
      <h3>Paste JSON from Claude</h3>
      <p class="muted">Paste Claude's JSON block here. It's checked first. Entries whose ID already exists are skipped, unless Claude has changed them (for example your reason for a mistake): those saved mistakes are updated, and their status stays as it is.</p>
      <textarea class="mono" rows="8" data-paste placeholder='{ "schema": "study-hub/v1", "tests": [...], "mistakes": [...] }'></textarea>
      <div class="btn-row">
        <button class="btn primary" data-check>Check &amp; import</button>
        <button class="btn" data-instructions>Instructions for Claude</button>
      </div>
      <div data-result></div>
    </section>

    <section class="card">
      <h3>Topic lists</h3>
      <p class="muted small">Used by the mistake form, weak spots, Today and Claude. Lists marked <b>unverified</b> follow the structure of each IB guide: check them against your copy, edit if needed, then tap <b>Mark as verified</b>.</p>
      ${subs.map(s => {
        const t = topicsFor(s.id);
        const n = t.tree.reduce((a, g) => a + g.subtopics.length, 0);
        return `<details class="topics" data-topics-for="${esc(s.id)}">
          <summary><span class="grow">${esc(s.name)}</span><span class="muted small">${n} ${s.kind === 'sat' ? 'skills' : 'sub-topics'}</span>${t.verified ? '<span class="chip ok">verified</span>' : '<span class="chip warn">unverified</span>'}</summary>
          <div class="topics-body">
            <p class="muted small">${esc(t.source || '')}. One ${s.kind === 'sat' ? 'domain' : 'topic'} per line, then its ${s.kind === 'sat' ? 'skills' : 'sub-topics'} on lines starting with “- ”.</p>
            <textarea class="mono" rows="12" data-topics="${esc(s.id)}">${esc(treeToText(t.tree))}</textarea>
            <div class="btn-row">
              <button class="btn primary" data-save-topics="${esc(s.id)}">Save list</button>
              ${t.verified ? '' : `<button class="btn" data-verify="${esc(s.id)}">Mark as verified</button>`}
              <button class="btn ghost" data-reset-topics="${esc(s.id)}">Reset to default</button>
            </div>
          </div>
        </details>`;
      }).join('')}
    </section>

    <section class="card">
      <h3>Danger zone</h3>
      <p class="muted">Deletes every test, mistake and photo on this iPad, the focus history and the SAT word list. Exam dates, grades, topic lists and your API key stay. Export first!</p>
      <button class="btn danger" data-wipe>Delete all data</button>
    </section>
    <p class="muted small center">Study Hub · data stored on this device only</p>`;

  /* --- Claude chat key --- */
  root.querySelector('[data-save-key]').addEventListener('click', () => {
    const v = root.querySelector('[data-key]').value;
    if (!v.trim()) return toast('Paste your key first');
    if (saveKeyFromInput(v)) renderSettings(root);
  });
  root.querySelector('[data-del-key]')?.addEventListener('click', async () => {
    if (!await confirmBox('Remove the API key from this iPad?', { ok: 'Remove' })) return;
    saveKeyFromInput(''); renderSettings(root);
  });

  /* --- grades --- */
  root.querySelector('[data-save-grades]').addEventListener('click', async () => {
    const saved = state.settings.grades || {};
    const grades = { ...saved };
    for (const s of subs) {
      const cur = root.querySelector(`[data-grade-cur="${s.id}"]`).value.trim();
      const tgt = root.querySelector(`[data-grade-tgt="${s.id}"]`).value.trim();
      // Only store what differs from the built-in values (or was stored before).
      if (saved[s.id] || cur !== (s.baseline?.value || '') || tgt !== (s.target?.value || '')) grades[s.id] = { current: cur, target: tgt };
    }
    await setSetting('grades', grades);
    toast('Grades saved');
  });

  /* --- exam dates --- */
  root.querySelectorAll('[data-exam]').forEach(inp => inp.addEventListener('change', async () => {
    const exams2 = state.settings.exams.map(e => e.id === inp.dataset.exam ? { ...e, date: inp.value } : e);
    await setSetting('exams', withDefaultExams(exams2));
    const def = DEFAULT_EXAMS.find(d => d.id === inp.dataset.exam)?.date;
    toast(!inp.value && def ? `Date reset to ${fmtDate(def)}` : 'Date saved');
  }));

  /* --- export / import --- */
  root.querySelector('[data-export]').addEventListener('click', async () => {
    if (await exportBackup()) toast('Backup exported');
  });
  root.querySelector('[data-file]').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    runImport(await file.text(), root.querySelector('[data-result]'));
    e.target.value = '';
  });
  root.querySelector('[data-check]').addEventListener('click', () =>
    runImport(root.querySelector('[data-paste]').value, root.querySelector('[data-result]'), () => { const p = root.querySelector('[data-paste]'); if (p) p.value = ''; }));
  root.querySelector('[data-instructions]').addEventListener('click', showInstructions);

  /* --- topic lists --- */
  // Saving re-draws the page: keep the list you were editing open.
  const keepOpen = id => { openTopics.add(id); };
  root.querySelectorAll('details[data-topics-for]').forEach(d => {
    if (openTopics.has(d.dataset.topicsFor)) d.open = true;
    d.addEventListener('toggle', () => { if (d.open) openTopics.add(d.dataset.topicsFor); else openTopics.delete(d.dataset.topicsFor); });
  });
  root.querySelectorAll('[data-save-topics]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.saveTopics;
    const tree = textToTree(root.querySelector(`[data-topics="${id}"]`).value, topicsFor(id).tree);
    if (!tree.length) return toast('List is empty, not saved');
    const empty = tree.filter(g => !g.subtopics.length).map(g => g.topic);
    keepOpen(id);
    await saveTopics(id, { tree });
    toast(empty.length ? `Saved. Note: ${empty.join(', ')} has no sub-topics, so only “(general)” can be picked` : 'Topic list saved');
  }));
  root.querySelectorAll('[data-verify]').forEach(b => b.addEventListener('click', async () => {
    keepOpen(b.dataset.verify);
    await saveTopics(b.dataset.verify, { verified: true });
    toast('Marked as verified');
  }));
  root.querySelectorAll('[data-reset-topics]').forEach(b => b.addEventListener('click', async () => {
    if (!await confirmBox('Reset this topic list to the built-in default? Existing mistakes keep their topics.', { ok: 'Reset' })) return;
    keepOpen(b.dataset.resetTopics);
    const topics = { ...(state.settings.topics || {}) };
    delete topics[b.dataset.resetTopics];
    await setSetting('topics', topics);
    toast('Topic list reset');
  }));

  /* --- wipe --- */
  root.querySelector('[data-wipe]').addEventListener('click', async () => {
    if (!hasAnyData()) return toast('Nothing to delete');
    if (!await confirmBox('Delete ALL tests, mistakes, photos and words? This cannot be undone.', { ok: 'Delete everything' })) return;
    for (const s of STORES) { for (const r of state[s]) await db.delete(s, r.id); state[s] = []; }
    await setSettings({ focus: null, focusLog: [], satWords: [] }, { quiet: true });
    emit(); toast('All data deleted');
  });
}

const openTopics = new Set(); // topic lists left open in Settings (while the app is open)

async function saveTopics(id, patch) {
  const topics = { ...(state.settings.topics || {}) };
  const cur = topicsFor(id);
  topics[id] = { verified: cur.verified, tree: cur.tree, ...(topics[id] || {}), ...patch };
  await setSetting('topics', topics);
}

/* ---------- topic list <-> text ---------- */
function treeToText(tree) {
  return tree.map(t => [t.topic, ...t.subtopics.map(s => `- ${s}`)].join('\n')).join('\n\n');
}
/** Parse the textarea back into a tree; keeps SAT "section" tags from the old tree. */
function textToTree(text, oldTree = []) {
  const tree = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[-•*]\s*/.test(line)) {
      if (!tree.length) tree.push({ topic: 'General', subtopics: [] });
      tree[tree.length - 1].subtopics.push(line.replace(/^[-•*]\s*/, ''));
    } else {
      const old = oldTree.find(o => o.topic === line);
      tree.push({ topic: line, subtopics: [], ...(old && old.section ? { section: old.section } : {}) });
    }
  }
  return tree;
}

/* ---------- Import flow: check → preview → confirm ---------- */
function runImport(text, out, onDone) {
  let data;
  try { data = extractJSON(text); }
  catch (e) { out.innerHTML = `<div class="notice bad"><b>That isn't valid JSON.</b><br>${esc(e.message)}</div>`; return; }

  const r = validatePayload(data);
  const n = r.toAdd;
  const ups = r.toUpdate || [];
  const reps = r.photoUpdates || [];
  const wUps = r.wordUpdates || [];
  const adds = n.tests.length + n.mistakes.length + n.practiceItems.length + n.photos.length + (n.words || []).length;
  const total = adds + ups.length + reps.length + wUps.length;
  const count = (k, one, many = one + 's') => `<b>${k}</b> ${k === 1 ? one : many}`;
  const addParts = [
    n.tests.length && count(n.tests.length, 'test'), n.mistakes.length && count(n.mistakes.length, 'mistake'),
    n.practiceItems.length && count(n.practiceItems.length, 'old practice item'), n.photos.length && count(n.photos.length, 'photo'),
    (n.words || []).length && count(n.words.length, 'word') + ' for the SAT word list',
  ].filter(Boolean);
  const label = !total ? 'Import' : !adds && !reps.length && !wUps.length ? `Update ${ups.length} mistake${ups.length === 1 ? '' : 's'}`
    : `Import${total ? ` ${total} item${total === 1 ? '' : 's'}` : ''}`;
  const upLines = ups.map(u => {
    const m = state.mistakes.find(x => x.id === u.id) || {};
    const name = [m.source || '', m.questionNumber ? `Q${m.questionNumber}` : ''].filter(Boolean).join(' ') || u.id;
    return `${name}: ${Object.keys(u.changes).map(f => FIELD_LABELS[f] || f).join(', ')}`;
  });
  const list = (items, cls, title) => items.length
    ? `<div class="notice ${cls}"><b>${title}</b><ul>${items.slice(0, 30).map(x => `<li>${esc(x)}</li>`).join('')}${items.length > 30 ? `<li>…and ${items.length - 30} more</li>` : ''}</ul></div>` : '';

  out.innerHTML = `
    ${list(r.errors, 'bad', `${r.errors.length} problem${r.errors.length === 1 ? '' : 's'}: these entries will NOT be imported`)}
    ${list(r.warnings, 'warn', 'Warnings (will still import)')}
    <div class="notice ok">
      ${[
        addParts.length ? `Ready to add ${addParts.join(', ')}.` : (total ? '' : 'Nothing new to add.'),
        ups.length ? `Ready to update <b>${ups.length}</b> saved mistake(s). Their status (open or mastered) stays the same.` : '',
        reps.length ? `Ready to replace ${count(reps.length, 'screenshot')} with a newer version.` : '',
        wUps.length ? `Ready to update ${count(wUps.length, 'word')} in the word list: ${esc(wUps.map(w => w.word).join(', '))}.` : '',
        r.skipped ? `${r.skipped} duplicate(s) already in the app will be skipped.` : '',
      ].filter(Boolean).join('<br>')}
    </div>
    ${list(upLines, 'info', 'What will change')}
    ${r.settings ? `<label class="check"><input type="checkbox" data-restore> Also restore exam dates, grades, topic lists and focus history from this backup</label>` : ''}
    <div class="btn-row">
      <button class="btn primary" data-commit ${total || r.settings ? '' : 'disabled'}>${label}</button>
      <button class="btn" data-cancel>Cancel</button>
    </div>`;

  out.querySelector('[data-cancel]').addEventListener('click', () => { out.innerHTML = ''; });
  out.querySelector('[data-commit]').addEventListener('click', async () => {
    const restore = !!out.querySelector('[data-restore]')?.checked;
    const c = await commitImport(r, { restoreSettings: restore });
    const addMsg = `Imported ${c.tests} test${c.tests === 1 ? '' : 's'} and ${c.mistakes} mistake${c.mistakes === 1 ? '' : 's'}${c.photos ? `, with ${c.photos} photo${c.photos === 1 ? '' : 's'}` : ''}`;
    const upMsg = `${c.updated} mistake${c.updated === 1 ? '' : 's'}`;
    const parts = [];
    if (c.tests || c.mistakes || c.practiceItems) parts.push(addMsg);
    else if (c.photos) parts.push(`Added ${c.photos} photo${c.photos === 1 ? '' : 's'}`);
    if (c.updated) parts.push(`Updated ${upMsg}`);
    if (c.replacedPhotos) parts.push(`Replaced ${c.replacedPhotos} screenshot${c.replacedPhotos === 1 ? '' : 's'}`);
    if (c.words) parts.push(`Added ${c.words} word${c.words === 1 ? '' : 's'} to the word list`);
    if (c.updatedWords) parts.push(`Updated ${c.updatedWords} word${c.updatedWords === 1 ? '' : 's'}`);
    toast(parts.join('. ') || addMsg);
    onDone && onDone();
  });
}

function showInstructions() {
  const text = claudeInstructions();
  openSheet({
    title: 'Instructions for Claude',
    wide: true,
    body: `<p class="muted">Paste this at the start of a Claude chat. Claude will then answer with JSON you can paste straight into Study Hub. It includes your current topic lists.</p>
      <textarea class="mono" rows="14" readonly>${esc(text)}</textarea>
      <div class="actions"><button class="btn" data-close>Close</button><button class="btn primary" data-copy>Copy</button></div>`,
    onMount: dlg => dlg.querySelector('[data-copy]').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); toast('Copied'); }
      catch { const ta = dlg.querySelector('textarea'); ta.select(); toast('Select all → Copy'); }
    }),
  });
}
