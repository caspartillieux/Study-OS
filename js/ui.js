/**
 * ui.js — small DOM helpers shared by every screen:
 * escaping, a bottom-sheet modal, a confirm dialog, toasts and form fields.
 */

/** Escape text before putting it inside an HTML string. Use for ALL user data. */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Toast ---------- */
let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- Sheet (modal) ---------- */

/**
 * Open a modal sheet. `body` is an HTML string. Returns the <dialog>.
 * `onMount(dialog)` wires up events. Closes on Cancel / ✕ / backdrop tap.
 */
export function openSheet({ title, body, onMount, wide = false }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'sheet' + (wide ? ' wide' : '');
  dlg.innerHTML = `
    <div class="sheet-head">
      <h2>${esc(title)}</h2>
      <button class="icon-btn" data-close aria-label="Close">✕</button>
    </div>
    <div class="sheet-body">${body}</div>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-close]')) closeSheet(dlg);
  });
  dlg.addEventListener('close', () => {
    dlg.remove();
    // Unlock page scrolling once no sheet is left open.
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('modal-open');
  });
  dlg.showModal();
  document.documentElement.classList.add('modal-open');
  onMount && onMount(dlg);
  return dlg;
}
/** Close a sheet. Its 'close' handler unlocks scrolling once no sheet is left,
 *  so closing one of two stacked sheets keeps the page underneath locked. */
export function closeSheet(dlg) {
  if (dlg.open) dlg.close();
}

/** Promise-based confirm with big buttons (native confirm is cramped on iPad). */
export function confirmBox(message, { ok = 'Delete', danger = true } = {}) {
  return new Promise(resolve => {
    let answered = false;
    const dlg = openSheet({
      title: 'Are you sure?',
      body: `<p class="lead">${esc(message)}</p>
        <div class="actions">
          <button class="btn" data-close>Cancel</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>
        </div>`,
      onMount: d => d.querySelector('[data-ok]').addEventListener('click', () => { answered = true; resolve(true); closeSheet(d); }),
    });
    dlg.addEventListener('close', () => { if (!answered) resolve(false); });
  });
}

/* ---------- Form field builders (return HTML strings) ---------- */

export function field(label, inner, { hint = '', full = false } = {}) {
  return `<label class="field${full ? ' full' : ''}"><span class="label">${esc(label)}</span>${inner}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</label>`;
}
export function input(name, value = '', attrs = '') {
  return `<input name="${name}" value="${esc(value)}" ${attrs}>`;
}
export function textarea(name, value = '', attrs = '') {
  return `<textarea name="${name}" ${attrs}>${esc(value)}</textarea>`;
}
/** options: array of strings or {value,label}; supports <optgroup> via {group, options} */
export function select(name, options, value = '', attrs = '') {
  const opt = o => {
    const v = typeof o === 'string' ? o : o.value;
    const l = typeof o === 'string' ? o : o.label;
    return `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`;
  };
  const body = options.map(o => o && o.group
    ? `<optgroup label="${esc(o.group)}">${o.options.map(opt).join('')}</optgroup>`
    : opt(o)).join('');
  return `<select name="${name}" ${attrs}>${body}</select>`;
}

/** Read a <form> into a plain object. */
export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

/** Segmented control (pill buttons). */
export function segmented(name, options, value) {
  return `<div class="seg" role="tablist" data-seg="${name}">${options.map(o =>
    `<button type="button" role="tab" class="${o.value === value ? 'on' : ''}" data-value="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>`;
}

/* Buttons with data-goto="<section id>" scroll smoothly to that section of the page. */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-goto]');
  if (!b) return;
  setTimeout(() => document.getElementById(b.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
});
