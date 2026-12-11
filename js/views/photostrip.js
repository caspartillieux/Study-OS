/**
 * photostrip.js — the "Photos" row inside the test and mistake forms,
 * plus a full-screen photo viewer.
 *
 * Nothing is written until the form is saved: new photos are held in memory
 * and removals are remembered, then `commit(ownerId)` applies both.
 */
import { compressPhoto, photoURL } from '../photos.js?v=202612111930';
import { newId } from '../model.js?v=202612111930';
import { save, remove, photosFor } from '../store.js?v=202612111930';
import { esc, toast, openSheet } from '../ui.js?v=202612111930';

/**
 * @param {HTMLElement} el      container to render into
 * @param {{ownerId, ownerType, subject, onAdd?(blob)}} o
 * @returns {{ commit(ownerId): Promise, count(): number, firstBlob(): Blob|null }}
 */
export function photoPicker(el, o) {
  const existing = o.ownerId ? photosFor(o.ownerId) : [];
  const added = [];            // { tempId, blob, width, height, url }
  const removed = new Set();   // ids of stored photos to delete on save

  const draw = () => {
    const shown = [
      ...existing.filter(p => !removed.has(p.id)).map(p => ({ key: p.id, url: photoURL(p), stored: true })),
      ...added.map(a => ({ key: a.tempId, url: a.url, stored: false })),
    ];
    el.innerHTML = `<div class="thumbs">
      ${shown.map(p => `<div class="thumb"><button type="button" class="thumb-img" data-view="${esc(p.key)}" style="background-image:url('${p.url}')" aria-label="View photo"></button>
        <button type="button" class="thumb-x" data-rm="${esc(p.key)}" aria-label="Remove photo">✕</button></div>`).join('')}
      <label class="thumb add" aria-label="Add photos">
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4H9zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>
        <span>Add photo</span>
        <input type="file" accept="image/*" multiple hidden>
      </label>
    </div>`;
  };

  el.addEventListener('change', async e => {
    if (!e.target.matches('input[type=file]')) return;
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) {
      try {
        const c = await compressPhoto(f);
        const a = { tempId: 'tmp-' + Math.random().toString(36).slice(2), ...c, url: URL.createObjectURL(c.blob) };
        added.push(a);
        draw();
        o.onAdd && o.onAdd(a.blob);
      } catch (err) { toast(err.message); }
    }
  });
  el.addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      const k = rm.dataset.rm;
      const i = added.findIndex(a => a.tempId === k);
      if (i >= 0) added.splice(i, 1); else removed.add(k);
      return draw();
    }
    const v = e.target.closest('[data-view]');
    if (v) viewPhoto(v.style.backgroundImage.slice(5, -2));
  });
  draw();

  return {
    count: () => existing.filter(p => !removed.has(p.id)).length + added.length,
    firstBlob: () => added[0]?.blob || existing.find(p => !removed.has(p.id))?.blob || null,
    allBlobs: () => [...existing.filter(p => !removed.has(p.id)).map(p => p.blob), ...added.map(a => a.blob)],
    async commit(ownerId) {
      for (const id of removed) await remove('photos', id);
      for (const a of added) {
        await save('photos', { id: newId(`${o.subject}-ph`), ownerType: o.ownerType, ownerId, subject: o.subject,
          blob: a.blob, width: a.width, height: a.height, createdAt: new Date().toISOString() });
      }
    },
  };
}

/** Full-screen viewer. Pinch to zoom works on the image. */
export function viewPhoto(url) {
  openSheet({
    title: 'Photo',
    wide: true,
    body: `<div class="viewer"><img src="${url}" alt="Photo"></div>`,
  });
}

/** Small read-only row of thumbnails (for lists and the retest quiz). */
export function thumbRow(ownerId, { big = false } = {}) {
  const ps = photosFor(ownerId);
  if (!ps.length) return '';
  return `<div class="thumbs ${big ? 'big' : ''}">${ps.map(p =>
    `<button type="button" class="thumb-img" data-photo="${esc(photoURL(p))}" style="background-image:url('${photoURL(p)}')" aria-label="View photo"></button>`).join('')}</div>`;
}

/* Any [data-photo] button anywhere opens the viewer. */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-photo]');
  if (b) { e.stopPropagation(); viewPhoto(b.dataset.photo); }
}, true);
