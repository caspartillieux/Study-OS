/**
 * store.js — the app's in-memory state, mirrored to IndexedDB.
 *
 * Views read from `state` synchronously and call the async save/delete
 * functions here. After any change, `emit()` re-renders the current screen.
 */
import { db } from './db.js?v=202612111930';
import { DEFAULT_TOPICS, DEFAULT_EXAMS, enabledSubjects } from './config.js?v=202612111930';

export const state = {
  tests: [],
  mistakes: [],
  practiceItems: [],
  photos: [],          // { id, ownerType: 'test'|'mistake', ownerId, subject, blob, width, height, createdAt }
  settings: {
    exams: DEFAULT_EXAMS.map(e => ({ ...e })),
    topics: {},           // per subject: { verified, tree } — overrides DEFAULT_TOPICS
    lastExportAt: null,   // ISO timestamp of last backup
    bannerSnoozedUntil: null,
  },
};

const listeners = new Set();
export const onChange = fn => listeners.add(fn);
export const emit = () => listeners.forEach(fn => fn());

export async function loadAll() {
  const [tests, mistakes, practiceItems, photos, settings] = await Promise.all([
    db.getAll('tests'), db.getAll('mistakes'), db.getAll('practiceItems'), db.getAll('photos'), db.allSettings(),
  ]);
  Object.assign(state, { tests, mistakes, practiceItems, photos });
  // Merge saved settings over defaults so new default keys still appear.
  Object.assign(state.settings, settings);
  // Make sure every default exam exists (e.g. if a new one is added to config).
  for (const e of DEFAULT_EXAMS) {
    if (!state.settings.exams.find(x => x.id === e.id)) state.settings.exams.push({ ...e });
  }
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
export const hasAnyData = () => state.tests.length + state.mistakes.length + state.practiceItems.length > 0;
export const subjects = () => enabledSubjects();
