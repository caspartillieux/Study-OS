/**
 * importexport.js — JSON backup (export) and merge-import with validation.
 *
 * The import format is documented in docs/import-schema.md. The validator is
 * deliberately forgiving about *spelling* (subject names, error-type labels,
 * nested practice items) but strict about anything that would corrupt data.
 */
import { SUBJECTS, ERROR_TYPES, PRACTICE_TYPES, IMPORT_SCHEMA_ID, SAT_DIFFICULTIES, hasFeature } from './config.js?v=202612131724';
import { makeTest, makeMistake, makePractice, makeWord, isValidISO, slug, todayISO } from './model.js?v=202612131724';
import { state, allSubtopics, topicsFor, setSetting, setSettings, emit, withDefaultExams, satWords } from './store.js?v=202612131724';
import { db } from './db.js?v=202612131724';
import { blobToDataURL, dataURLToBlob, forgetPhotoURL } from './photos.js?v=202612131724';

/* ---------- Normalisers: accept ids, names or labels ---------- */
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Short stable fingerprint of a string (FNV-1a), for ids made from content. */
const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };

/** Subject id from an id, name, tab label or alias ("Maths AI HL", "Extended Essay", "tok"…). */
function resolveSubject(v) {
  const n = norm(v);
  if (!n) return null;
  const s = SUBJECTS.find(s => s.enabled && [s.id, s.name, s.short, ...(s.aliases || [])].some(a => norm(a) === n));
  return s ? s.id : null;
}
function resolveErrorType(v) {
  const n = norm(v);
  const e = ERROR_TYPES.find(e => norm(e.id) === n || norm(e.label) === n);
  return e ? e.id : null;
}
function resolvePracticeType(v) {
  const n = norm(v);
  const p = PRACTICE_TYPES.find(p => norm(p.id) === n || norm(p.label) === n);
  if (p) return p.id;
  if (['sat', 'satbank', 'questionbank'].includes(n)) return 'sat_bank';
  if (['ib', 'ibpastpaper', 'pastpaper'].includes(n)) return 'ib_ref';
  if (['video', 'yt'].includes(n)) return 'youtube';
  return null;
}
/** Match a topic/subtopic pair against the subject's list (case-insensitive). */
function resolveTopic(subject, topic, subtopic) {
  const list = allSubtopics(subject);
  const nt = norm(topic), ns = norm(subtopic);
  // Exact subtopic match wins; it also fills in a missing/misspelt topic.
  let hit = list.find(x => norm(x.subtopic) === ns);
  // Bio: allow just the code, e.g. "C1.1".
  if (!hit && ns) hit = list.find(x => norm(x.subtopic).startsWith(ns) && ns.length >= 3);
  if (hit) return { ...hit, known: true };
  const topicHit = topicsFor(subject).tree.find(t => norm(t.topic) === nt);
  return { topic: topicHit ? topicHit.topic : (topic || ''), subtopic: subtopic || '', known: false };
}

/** Pull the first {...} JSON object out of pasted text (handles ```json fences). */
export function extractJSON(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* fall through */ } }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1)); // throws a readable error
  throw new Error('No JSON object found. Paste the whole block starting with { and ending with }.');
}

/**
 * Validate a parsed payload. Returns
 *   { errors: [], warnings: [], toAdd: {tests, mistakes, practiceItems}, skipped: n, settings }
 * Nothing is written to the database here.
 */
export function validatePayload(data) {
  const errors = [], warnings = [];
  const toAdd = { tests: [], mistakes: [], practiceItems: [], photos: [] };
  // Mistakes already in the app whose fields this paste changes (see UPDATABLE).
  const toUpdate = [];
  let skipped = 0;

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { errors: ['The top level must be an object like { "schema": "study-hub/v1", "tests": [...], "mistakes": [...] }.'], warnings, toAdd, skipped };
  }
  if (data.schema && data.schema !== IMPORT_SCHEMA_ID) warnings.push(`Schema is "${data.schema}", expected "${IMPORT_SCHEMA_ID}". Trying anyway.`);

  const existing = {
    tests: new Set(state.tests.map(r => r.id)),
    mistakes: new Set(state.mistakes.map(r => r.id)),
    practiceItems: new Set(state.practiceItems.map(r => r.id)),
  };
  const seen = { tests: new Set(), mistakes: new Set(), practiceItems: new Set() };
  // Backups made by the app are never used to change saved mistakes: an old
  // backup must not overwrite newer edits. Only pastes from Claude update.
  const isBackup = !!(data.exportedAt || data.app);
  /** true if this id should be skipped (already stored or repeated in the paste) */
  const dup = (kind, id) => {
    if (existing[kind].has(id) || seen[kind].has(id)) { skipped++; return true; }
    seen[kind].add(id); return false;
  };
  const arr = (v, name) => {
    if (v == null) return [];
    if (!Array.isArray(v)) { errors.push(`"${name}" must be a list [ ... ].`); return []; }
    return v;
  };

  /* --- tests --- */
  arr(data.tests, 'tests').forEach((t, i) => {
    const where = `tests[${i}]${t && t.name ? ` ("${t.name}")` : ''}`;
    if (!t || typeof t !== 'object') return errors.push(`${where}: must be an object.`);
    const subject = resolveSubject(t.subject);
    if (!subject) return errors.push(`${where}: unknown subject "${t.subject}". Use one of: ${SUBJECTS.filter(s => s.enabled).map(s => s.id).join(', ')}.`);
    if (!t.name) return errors.push(`${where}: "name" is required.`);
    if (!isValidISO(t.date)) return errors.push(`${where}: "date" must look like 2026-11-20.`);
    const id = t.id ? String(t.id) : `${subject}-${t.date.replace(/-/g, '')}-${slug(t.name)}`;
    if (!t.id) warnings.push(`${where}: no id, using "${id}".`);
    if (t.score != null && t.maxScore != null && Number(t.score) > Number(t.maxScore)) warnings.push(`${where}: score is higher than maxScore.`);
    const subj = SUBJECTS.find(s => s.id === subject);
    if (!hasFeature(subj, 'tests')) warnings.push(`${where}: the ${subj.short} page doesn't show tests (scores live in Bluebook). It's kept in your data and backups.`);
    if (dup('tests', id)) return;
    toAdd.tests.push(makeTest({ ...t, id, subject }));
  });

  const testIds = new Set([...existing.tests, ...seen.tests]);

  /* --- mistakes (may contain nested practice items) --- */
  const nestedPractice = [];
  arr(data.mistakes, 'mistakes').forEach((m, i) => {
    const where = `mistakes[${i}]${m && m.questionNumber ? ` (Q${m.questionNumber})` : ''}`;
    if (!m || typeof m !== 'object') return errors.push(`${where}: must be an object.`);
    const subject = resolveSubject(m.subject);
    if (!subject) return errors.push(`${where}: unknown subject "${m.subject}". Use one of: ${SUBJECTS.filter(s => s.enabled).map(s => s.id).join(', ')}.`);
    const errorType = resolveErrorType(m.errorType);
    if (!errorType) return errors.push(`${where}: unknown errorType "${m.errorType}". Use one of: ${ERROR_TYPES.map(e => e.id).join(', ')}.`);
    if (m.marksLost != null && !Number.isFinite(Number(m.marksLost))) return errors.push(`${where}: marksLost must be a number.`);
    if (m.marksAvailable != null && !Number.isFinite(Number(m.marksAvailable))) return errors.push(`${where}: marksAvailable must be a number.`);
    if (Number(m.marksLost) > Number(m.marksAvailable)) warnings.push(`${where}: marksLost is more than marksAvailable.`);
    if (m.status && !['open', 'retesting', 'mastered'].includes(m.status)) return errors.push(`${where}: status must be open or mastered.`);
    if (m.testId && !testIds.has(String(m.testId))) warnings.push(`${where}: testId "${m.testId}" not found. The mistake will be imported without a test link.`);

    const t = resolveTopic(subject, m.topic, m.subtopic);
    // An update that leaves the topic out keeps the saved one: nothing to warn about.
    const topicGiven = m.topic != null || m.subtopic != null;
    const updatingSaved = !isBackup && m.id && existing.mistakes.has(String(m.id));
    if (!t.known && (topicGiven || !updatingSaved)) warnings.push(`${where}: "${m.subtopic || m.topic || '(no topic)'}" is not in the ${subject} topic list. Kept as written.`);
    let difficulty = m.difficulty || '';
    if (difficulty) {
      const d = SAT_DIFFICULTIES.find(x => norm(x) === norm(difficulty));
      if (d) difficulty = d; else warnings.push(`${where}: difficulty "${difficulty}" should be Easy, Medium or Hard.`);
    }

    // No id: build one from the mistake itself, so pasting the same mistake
    // again is still skipped, but two different mistakes never share an id
    // (e.g. two SAT "Q8"s from different practice tests).
    const id = m.id ? String(m.id)
      : `${m.testId || [subject, m.source && slug(m.source)].filter(Boolean).join('-')}-q${slug(m.questionNumber || 'x')}-${hash([subject, m.testId, m.source, m.questionNumber, t.topic, t.subtopic, m.prompt, m.marksLost, m.marksAvailable].map(v => String(v ?? '')).join('|'))}`;
    if (!m.id) warnings.push(`${where}: no id, using "${id}".`);

    // Nested practice items are flattened and linked to this mistake.
    const nested = m.practiceItems || m.practice || [];
    if (Array.isArray(nested)) nested.forEach((p, j) => nestedPractice.push({ p, where: `${where}.practiceItems[${j}]`, parent: { id, subject, topic: t.topic, subtopic: t.subtopic, difficulty } }));

    // Same id as a saved mistake: update the fields this entry gives, if any changed.
    if (!isBackup && existing.mistakes.has(id) && !seen.mistakes.has(id)) {
      seen.mistakes.add(id);
      const saved = state.mistakes.find(x => x.id === id);
      const given = {
        ...m, errorType,
        ...(m.difficulty ? { difficulty } : {}),
        ...(topicGiven ? { topic: t.topic, subtopic: t.subtopic } : {}),
      };
      const changes = {};
      for (const f of UPDATABLE) {
        if (!(f in given) || given[f] == null) continue;
        let v = given[f];
        if (f === 'marksLost' || f === 'marksAvailable') v = Number(v);
        else v = String(v).trim();
        if (v !== (saved[f] ?? '')) changes[f] = v;
      }
      if (Object.keys(changes).length) toUpdate.push({ id, where, changes });
      else skipped++;
      return;
    }
    if (dup('mistakes', id)) return;
    toAdd.mistakes.push(makeMistake({
      ...m, id, subject, errorType, difficulty, topic: t.topic, subtopic: t.subtopic,
      testId: m.testId && testIds.has(String(m.testId)) ? String(m.testId) : '',
      createdAt: m.createdAt || new Date().toISOString(),
    }));
  });

  /* --- practice items (top level + nested) --- */
  const practice = [
    ...arr(data.practiceItems, 'practiceItems').map((p, i) => ({ p, where: `practiceItems[${i}]`, parent: null })),
    ...nestedPractice,
  ];
  const mistakeIds = new Set([...existing.mistakes, ...seen.mistakes]);
  practice.forEach(({ p, where, parent }, i) => {
    if (!p || typeof p !== 'object') return errors.push(`${where}: must be an object.`);
    const subject = resolveSubject(p.subject || (parent && parent.subject));
    if (!subject) return errors.push(`${where}: unknown subject "${p.subject}".`);
    const type = resolvePracticeType(p.type);
    if (!type) return errors.push(`${where}: type must be one of ${PRACTICE_TYPES.map(x => x.id).join(', ')}.`);
    if (!p.title) return errors.push(`${where}: "title" is required.`);
    if (type === 'youtube' && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(p.url || '')) return errors.push(`${where}: youtube items need a https://youtube.com or https://youtu.be url.`);
    if (type === 'ib_ref' && p.url) warnings.push(`${where}: IB references should not carry a link (school access only). The url was dropped.`);
    const mistakeId = p.mistakeId || (parent && parent.id) || '';
    if (mistakeId && !mistakeIds.has(mistakeId)) warnings.push(`${where}: mistakeId "${mistakeId}" not found. Kept as a topic-level item.`);
    const t = resolveTopic(subject, p.topic || (parent && parent.topic), p.subtopic || (parent && parent.subtopic));
    const id = p.id ? String(p.id) : `${mistakeId || subject}-p${slug(p.title.slice(0, 20))}`;
    if (!p.id) warnings.push(`${where}: no id, using "${id}".`);
    if (dup('practiceItems', id)) return;
    toAdd.practiceItems.push(makePractice({
      ...p, id, subject, type, topic: t.topic, subtopic: t.subtopic,
      url: type === 'ib_ref' ? '' : p.url,
      difficulty: p.difficulty || (parent && parent.difficulty) || '',
      mistakeId: mistakeIds.has(mistakeId) ? mistakeId : '',
    }));
  });

  /* --- photos (backups, or screenshots sent with a paste) ---
     A paste that sends a photo with a saved photo's id replaces it if the
     picture changed (compared by a fingerprint); backups never replace. */
  const ownerIds = new Set([...existing.tests, ...seen.tests, ...mistakeIds]);
  const savedPhotos = new Map(state.photos.map(p => [p.id, p]));
  const photoUpdates = [];
  arr(data.photos, 'photos').forEach((ph, i) => {
    const where = `photos[${i}]`;
    if (!ph || !ph.id || !/^data:image\//.test(ph.dataUrl || '')) return errors.push(`${where}: not a valid photo.`);
    if (!ownerIds.has(ph.ownerId)) return warnings.push(`${where}: its test/mistake isn't in the app, so it was skipped.`);
    const srcHash = ph.srcHash || hash(ph.dataUrl);
    if (toAdd.photos.some(x => x.id === ph.id) || photoUpdates.some(x => x.id === ph.id)) { skipped++; return; }
    const saved = savedPhotos.get(ph.id);
    if (saved) {
      if (isBackup || saved.srcHash === srcHash || saved.ownerId !== ph.ownerId) { skipped++; return; }
      photoUpdates.push({ ...ph, srcHash, createdAt: saved.createdAt || ph.createdAt });
      return;
    }
    toAdd.photos.push({ ...ph, srcHash });
  });

  /* --- SAT word list: { word, meaning, example?, mistakeId? } ---
     The same word again (any capitals) is a duplicate; a paste that changes
     its meaning or example updates it (backups never do). */
  const wordsToAdd = [], wordUpdates = [];
  const savedWords = new Map(satWords().map(w => [norm(w.word), w]));
  arr(data.words, 'words').forEach((w, i) => {
    const where = `words[${i}]${w && w.word ? ` ("${w.word}")` : ''}`;
    if (!w || typeof w !== 'object' || !String(w.word ?? '').trim()) return errors.push(`${where}: needs a "word".`);
    const k = norm(w.word);
    if (!w.meaning) warnings.push(`${where}: no meaning yet. You can add it in the word list.`);
    let mistakeId = w.mistakeId ? String(w.mistakeId) : '';
    if (mistakeId && !mistakeIds.has(mistakeId)) { warnings.push(`${where}: mistake "${mistakeId}" isn't in the app, so the word is added without a link.`); mistakeId = ''; }
    if (wordsToAdd.some(x => norm(x.word) === k) || wordUpdates.some(x => x.k === k)) { skipped++; return; }
    const saved = savedWords.get(k);
    if (saved) {
      const changes = {};
      if (!isBackup) for (const f of ['meaning', 'example']) {
        const v = w[f] == null ? null : String(w[f]).trim();
        if (v != null && v !== (saved[f] || '')) changes[f] = v;
      }
      if (!isBackup && mistakeId && !saved.mistakeId) changes.mistakeId = mistakeId;
      if (Object.keys(changes).length) wordUpdates.push({ k, id: saved.id, word: saved.word, changes });
      else skipped++;
      return;
    }
    wordsToAdd.push(makeWord({ ...w, mistakeId }));
  });

  // Full backups also carry settings (exam dates, edited topics).
  const settings = data.settings && typeof data.settings === 'object' ? data.settings : null;
  toAdd.words = wordsToAdd;
  return { errors, warnings, toAdd, toUpdate, photoUpdates, wordUpdates, skipped, settings };
}

/** Mistake fields a paste may change on a saved mistake. Never status, dates or links. */
export const UPDATABLE = ['questionNumber', 'marksLost', 'marksAvailable', 'topic', 'subtopic', 'difficulty',
  'questionType', 'errorType', 'prompt', 'myReason', 'correctReasoning', 'source', 'myAnswer', 'correctAnswer'];

/** Readable names for the preview. */
export const FIELD_LABELS = {
  questionNumber: 'question number', marksLost: 'marks lost', marksAvailable: 'marks available',
  topic: 'topic', subtopic: 'subtopic', difficulty: 'difficulty', questionType: 'question type',
  errorType: 'error type', prompt: 'question', myReason: 'my reason', correctReasoning: 'what the answer needs',
  source: 'source', myAnswer: 'your answer', correctAnswer: 'correct answer',
};

/** Write a validated result. Returns counts. */
export async function commitImport(result, { restoreSettings = false } = {}) {
  const { toAdd } = result;
  // Photos arrive as data URLs; store them as Blobs.
  const photos = [];
  for (const ph of toAdd.photos || []) {
    const { dataUrl, ...rest } = ph;
    photos.push({ ...rest, blob: await dataURLToBlob(dataUrl) });
  }
  toAdd.photos = photos;
  // Changed screenshots: swap the picture, keep the photo's id and place.
  const replaced = [];
  for (const ph of result.photoUpdates || []) {
    const { dataUrl, ...rest } = ph;
    const i = state.photos.findIndex(x => x.id === ph.id);
    if (i < 0) continue;
    const rec = { ...state.photos[i], ...rest, blob: await dataURLToBlob(dataUrl) };
    await db.put('photos', rec);
    forgetPhotoURL(rec.id);
    state.photos[i] = rec;
    replaced.push(rec.id);
  }
  for (const kind of ['tests', 'mistakes', 'practiceItems', 'photos']) {
    if (toAdd[kind].length) {
      await db.putMany(kind, toAdd[kind]);
      state[kind].push(...toAdd[kind]);
    }
  }
  if (restoreSettings && result.settings) {
    const s = result.settings, out = {};
    if (Array.isArray(s.exams)) out.exams = withDefaultExams(s.exams);
    if (s.topics && typeof s.topics === 'object') out.topics = s.topics;
    if (s.grades && typeof s.grades === 'object') out.grades = s.grades;
    if (Array.isArray(s.focusLog)) {
      // Merge, skipping entries already here.
      const have = new Set((state.settings.focusLog || []).map(e => `${e.date}|${e.sid}|${e.key}`));
      out.focusLog = [...(state.settings.focusLog || []), ...s.focusLog.filter(e => e && e.date && e.sid && !have.has(`${e.date}|${e.sid}|${e.key}`))];
    }
    await setSettings(out, { quiet: true });
  }
  // Updates to saved mistakes: keep status, mastered date, created date and test link.
  const updated = [];
  for (const u of result.toUpdate || []) {
    const i = state.mistakes.findIndex(x => x.id === u.id);
    if (i < 0) continue;
    updated.push({ ...state.mistakes[i], ...u.changes, updatedAt: new Date().toISOString() });
  }
  if (updated.length) {
    await db.putMany('mistakes', updated);
    for (const r of updated) state.mistakes[state.mistakes.findIndex(x => x.id === r.id)] = r;
  }
  // Word list: add new words, apply changed meanings.
  const newWords = toAdd.words || [], wordUps = result.wordUpdates || [];
  if (newWords.length || wordUps.length) {
    const list = satWords().map(w => { const u = wordUps.find(x => x.id === w.id); return u ? { ...w, ...u.changes } : w; });
    await setSettings({ satWords: [...list, ...newWords] }, { quiet: true });
  }
  emit();
  return { words: newWords.length, updatedWords: wordUps.length, updated: updated.length, replacedPhotos: replaced.length, tests: toAdd.tests.length, mistakes: toAdd.mistakes.length, practiceItems: toAdd.practiceItems.length, photos: toAdd.photos.length, skipped: result.skipped };
}

/* ---------- Export ---------- */

export async function buildExport({ includePhotos = true } = {}) {
  const { exams, topics, grades, focusLog } = state.settings;
  const photos = [];
  if (includePhotos) {
    for (const { blob, ...rest } of state.photos) photos.push({ ...rest, dataUrl: await blobToDataURL(blob) });
  }
  return {
    schema: IMPORT_SCHEMA_ID,
    exportedAt: new Date().toISOString(),
    app: 'Study Hub',
    tests: state.tests,
    mistakes: state.mistakes,
    practiceItems: state.practiceItems,
    photos,
    words: satWords(),
    settings: { exams, topics, grades, focusLog },
  };
}

/**
 * Save a backup file. On iPad the Share sheet is the most reliable route
 * (it works in Safari *and* from the Home Screen app): choose "Save to Files".
 * Falls back to a normal download link.
 */
export async function exportBackup() {
  const json = JSON.stringify(await buildExport());
  const name = `study-hub-backup-${todayISO()}.json`;
  const file = new File([json], name, { type: 'application/json' });

  let ok = false;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      ok = true;
    } catch (e) {
      if (e.name === 'AbortError') return false; // user closed the share sheet
    }
  }
  if (!ok) {
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    ok = true;
  }
  await setSetting('lastExportAt', new Date().toISOString());
  return ok;
}
