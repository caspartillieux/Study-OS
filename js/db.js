/**
 * db.js — a tiny promise wrapper around IndexedDB.
 *
 * Stores:
 *   tests         keyPath id
 *   mistakes      keyPath id
 *   practiceItems keyPath id
 *   photos        keyPath id    (compressed JPEG Blobs, linked by ownerId)
 *   settings      keyPath key   (exam dates, topic lists, last export time, ...)
 *
 * Everything stays on the iPad. Nothing is ever sent anywhere.
 */

const DB_NAME = 'study-hub';
const DB_VERSION = 2; // v2 adds the photos store
export const STORES = ['tests', 'mistakes', 'practiceItems', 'photos'];

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ['tests', 'mistakes', 'practiceItems']) {
        if (!db.objectStoreNames.contains(name)) {
          const os = db.createObjectStore(name, { keyPath: 'id' });
          os.createIndex('subject', 'subject');
        }
      }
      if (!db.objectStoreNames.contains('photos')) {
        const os = db.createObjectStore('photos', { keyPath: 'id' });
        os.createIndex('ownerId', 'ownerId');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    // Another copy of Study Hub (an old tab, or the Home Screen app in the
    // background) still has the database open, so the upgrade has to wait.
    // Tell the person instead of sitting on "Loading…" forever.
    req.onblocked = () => window.dispatchEvent(new CustomEvent('studyhub:db-blocked'));
    req.onsuccess = () => {
      const db = req.result;
      // If a newer version of the app needs to upgrade the database, let go
      // of it straight away so that version isn't blocked by this one.
      db.onversionchange = () => {
        db.close();
        window.dispatchEvent(new CustomEvent('studyhub:updated'));
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/** Run fn(store) inside a transaction and resolve when it commits. */
async function tx(storeName, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeName, mode);
    const store = t.objectStore(storeName);
    let result;
    const r = fn(store);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const db = {
  getAll: (store) => tx(store, 'readonly', s => s.getAll()),
  put: (store, value) => tx(store, 'readwrite', s => s.put(value)),
  delete: (store, id) => tx(store, 'readwrite', s => s.delete(id)),
  /** Write many records in one transaction (used by import). */
  putMany: (store, values) => tx(store, 'readwrite', s => { values.forEach(v => s.put(v)); }),
  getSetting: async (key, fallback) => {
    const row = await tx('settings', 'readonly', s => s.get(key));
    return row ? row.value : fallback;
  },
  setSetting: (key, value) => tx('settings', 'readwrite', s => s.put({ key, value })),
  allSettings: async () => {
    const rows = await tx('settings', 'readonly', s => s.getAll());
    return Object.fromEntries(rows.map(r => [r.key, r.value]));
  },
};

/** Ask Safari to keep our data even when storage is low. Best effort. */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* not supported */ }
  return false;
}
