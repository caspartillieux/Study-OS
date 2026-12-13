/**
 * store.js — the app's in-memory state, mirrored to IndexedDB.
 *
 * Views read from `state` synchronously and call the async save/delete
 * functions here. After any change, `emit()` re-renders the current screen.
 */
import { db } from './db.js?v=202612131730';
import { DEFAULT_TOPICS, DEFAULT_EXAMS, enabledSubjects } from './config.js?v=202612131730';

export const state = {
  tests: [],
  mistakes: [],
  practiceItems: [],
  photos: [],          // { id, ownerType: 'test'|'mistake', ownerId, subject, blob, width, height, createdAt }
  settings: {
    exams: DEFAULT_EXAMS.map(e => ({ ...e })),
    topics: {},           // per subject: { verified, tree } — overrides DEFAULT_TOPICS
    grades: {},           // per subject: { current, target } — overrides the config baseline/target
    focus: null,          // today's focus topics: { date, subjects: { [sid]: { picks: [...], done: [keys] } } }
    focusLog: [],         // focus topics ticked off: [{ date, sid, key, label }] (for the weekly report)
    satWords: [],         // SAT word list: [{ id, word, meaning, example, mistakeId, streak, known, addedAt }]
    lastExportAt: null,   // ISO timestamp of last backup
    bannerSnoozedUntil: null,
  },
};

const listeners = new Set();
export const onChange = fn => listeners.add(fn);
export const offChange = fn => listeners.delete(fn);
export const emit = () => listeners.forEach(fn => fn());

export async function loadAll() {
  const [tests, mistakes, practiceItems, photos, settings] = await Promise.all([
    db.getAll('tests'), db.getAll('mistakes'), db.getAll('practiceItems'), db.getAll('photos'), db.allSettings(),
  ]);
  Object.assign(state, { tests, mistakes, practiceItems, photos });
  // Merge saved settings over defaults so new default keys still appear.
  Object.assign(state.settings, settings);
  state.settings.exams = withDefaultExams(state.settings.exams);
}

/** Every default exam present (e.g. TOK and EE deadlines added later), in config order.
 *  A date left empty falls back to the default (so a new default, like the SAT date, shows up). */
export function withDefaultExams(exams) {
  const list = Array.isArray(exams) ? exams.filter(e => e && e.id) : [];
  const out = DEFAULT_EXAMS.map(d => {
    const saved = list.find(x => x.id === d.id);
    return saved ? { ...d, date: saved.date || d.date } : { ...d };
  });
  return out.concat(list.filter(x => !DEFAULT_EXAMS.some(d => d.id === x.id)));
}

/* ---------- Generic CRUD ---------- */
const keyFor = { tests: 'tests', mistakes: 'mistakes', practiceItems: 'practiceItems', photos: 'photos' };

export async function save(storeName, record) {
  await db.put(storeName, record);
  const list = state[keyFor[storeName]];
  const i = list.findIndex(r => r.id === record.id);
  if (i >= 0) list[i] = record; else list.push(record);
  emit();
}

export async function remove(storeName, id) {
  await db.delete(storeName, id);
  state[keyFor[storeName]] = state[keyFor[storeName]].filter(r => r.id !== id);
  emit();
}

export async function setSetting(key, value) {
  state.settings[key] = value;
  await db.setSetting(key, value);
  emit();
}

/** Save several settings and re-draw once. `quiet` saves without re-drawing
 *  (used while a page is being drawn, e.g. to remember today's focus topics). */
export async function setSettings(values, { quiet = false } = {}) {
  for (const [k, v] of Object.entries(values)) {
    state.settings[k] = v;
    await db.setSetting(k, v);
  }
  if (!quiet) emit();
}

/* ---------- Grades (shown at the top of each subject page) ---------- */

/** { current, target } for a subject: your edits win over the config defaults. */
export function gradesFor(subj) {
  const g = (state.settings.grades || {})[subj.id] || {};
  return {
    current: g.current != null ? String(g.current) : (subj.baseline?.value || ''),
    target: g.target != null ? String(g.target) : (subj.target?.value || ''),
  };
}
export function setGrades(sid, current, target) {
  const grades = { ...(state.settings.grades || {}) };
  grades[sid] = { current: String(current ?? '').trim(), target: String(target ?? '').trim() };
  return setSetting('grades', grades);
}

/* ---------- Topics ---------- */

/** The topic tree for a subject: Settings edits win over config defaults. */
export function topicsFor(subjectId) {
  const saved = state.settings.topics && state.settings.topics[subjectId];
  const def = DEFAULT_TOPICS[subjectId] || { verified: false, tree: [] };
  return saved ? { ...def, ...saved } : def;
}
export function allSubtopics(subjectId) {
  return topicsFor(subjectId).tree.flatMap(t => t.subtopics.map(s => ({ topic: t.topic, subtopic: s })));
}

/* ---------- Convenience selectors ---------- */
export const testsFor = sid => state.tests.filter(t => t.subject === sid).sort((a, b) => a.date.localeCompare(b.date));
export const mistakesFor = sid => state.mistakes.filter(m => m.subject === sid);
export const practiceFor = sid => state.practiceItems.filter(p => p.subject === sid);
export const testById = id => state.tests.find(t => t.id === id);
/** Photos attached to a test or mistake, oldest first. */
export const photosFor = ownerId => state.photos.filter(p => p.ownerId === ownerId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const hasAnyData = () => state.tests.length + state.mistakes.length + state.practiceItems.length + satWords().length > 0;
/** The SAT word list (Words in Context), saved with the settings. */
export const satWords = () => (Array.isArray(state.settings.satWords) ? state.settings.satWords : []);
export const subjects = () => enabledSubjects();
