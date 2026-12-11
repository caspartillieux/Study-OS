/**
 * importexport.js — JSON backup (export) and merge-import with validation.
 *
 * The import format is documented in docs/import-schema.md. The validator is
 * deliberately forgiving about *spelling* (subject names, error-type labels,
 * nested practice items) but strict about anything that would corrupt data.
 */
import { SUBJECTS, ERROR_TYPES, PRACTICE_TYPES, IMPORT_SCHEMA_ID, SAT_DIFFICULTIES, hasFeature } from './config.js?v=202612112122';
import { makeTest, makeMistake, makePractice, isValidISO, slug, todayISO } from './model.js?v=202612112122';
import { state, allSubtopics, topicsFor, setSetting, setSettings, emit, withDefaultExams } from './store.js?v=202612112122';
import { db } from './db.js?v=202612112122';
import { blobToDataURL, dataURLToBlob } from './photos.js?v=202612112122';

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
    if (!t.known) warnings.push(`${where}: "${m.subtopic || m.topic || '(no topic)'}" is not in the ${subject} topic list. Kept as written.`);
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

  /* --- photos (only in backups made by the app) --- */
  const ownerIds = new Set([...existing.tests, ...seen.tests, ...mistakeIds]);
  const havePhotos = new Set(state.photos.map(p => p.id));
  arr(data.photos, 'photos').forEach((ph, i) => {
    const where = `photos[${i}]`;
    if (!ph || !ph.id || !/^data:image\//.test(ph.dataUrl || '')) return errors.push(`${where}: not a valid photo.`);
    if (!ownerIds.has(ph.ownerId)) return warnings.push(`${where}: its test/mistake isn't in the app, so it was skipped.`);
    if (havePhotos.has(ph.id) || toAdd.photos.some(x => x.id === ph.id)) { skipped++; return; }
    toAdd.photos.push(ph);
  });

  // Full backups also carry settings (exam dates, edited topics).
  const settings = data.settings && typeof data.settings === 'object' ? data.settings : null;
  return { errors, warnings, toAdd, skipped, settings };
}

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
  emit();
  return { tests: toAdd.tests.length, mistakes: toAdd.mistakes.length, practiceItems: toAdd.practiceItems.length, photos: toAdd.photos.length, skipped: result.skipped };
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
