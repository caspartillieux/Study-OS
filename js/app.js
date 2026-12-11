/**
 * app.js — starts the app: loads data, draws the header and subject tabs,
 * and shows either a subject's one-page dashboard or Settings.
 *
 * URL hash format:  #/bio   #/sat   #/settings
 * (Old links such as #/bio/log still work: they open the Biology page.)
 */
import { enabledSubjects, subjectById, EXPORT_REMINDER_DAYS } from './config.js?v=202612111930';
import { loadAll, onChange, state, hasAnyData, setSetting, mistakesFor } from './store.js?v=202612111930';
import { isDue } from './model.js?v=202612111930';
import { requestPersistence } from './db.js?v=202612111930';
import { esc, $, toast } from './ui.js?v=202612111930';
import { exportBackup } from './importexport.js?v=202612111930';
import { renderDashboard } from './views/dashboard.js?v=202612111930';
import { renderSettings } from './views/settings.js?v=202612111930';
import { openMistakeForm, openTestForm } from './views/forms.js?v=202612111930';

/* ---------- Routing ---------- */
const LAST_ROUTE_KEY = 'studyhub:lastRoute';

function parseRoute() {
  const [, a] = (location.hash || '').split('/');
  if (a === 'settings') return { settings: true };
  const s = subjectById(a);
  return { subj: s && s.enabled ? s : enabledSubjects()[0] };
}

/* ---------- Theme: each subject has its own soft colours ---------- */
function applyTheme(subj) {
  const t = (subj && subj.theme) || enabledSubjects()[0].theme;
  const r = document.documentElement.style;
  r.setProperty('--accent', t.accent);
  r.setProperty('--hero-from', t.from);
  r.setProperty('--hero-to', t.to);
  r.setProperty('--tint', t.tint);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.tint);
}

/* ---------- Rendering ---------- */
const dueCount = sid => mistakesFor(sid).filter(m => isDue(m)).length;

function renderChrome(route) {
  $('#settings-btn').classList.toggle('on', !!route.settings);
  $('#subject-tabs').innerHTML = enabledSubjects().map(s => {
    const on = route.subj && route.subj.id === s.id;
    const n = dueCount(s.id);
    return `<a role="tab" href="#/${s.id}" class="subject-tab ${on ? 'on' : ''}" aria-selected="${on}" style="--dot:${s.theme?.accent || 'var(--accent)'}">
      <span class="dot"></span>${esc(s.name)}${n ? `<span class="badge" title="${n} retest${n === 1 ? '' : 's'} due">${n}</span>` : ''}</a>`;
  }).join('');
  $('#fab').hidden = !!route.settings;
  renderBanner();
}

/** Backup reminder: shown when there's data and no export for 7+ days. */
function renderBanner() {
  const el = $('#banner');
  const last = state.settings.lastExportAt;
  const snooze = state.settings.bannerSnoozedUntil;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : Infinity;
  const show = hasAnyData() && days >= EXPORT_REMINDER_DAYS && !(snooze && Date.now() < new Date(snooze));
  el.hidden = !show;
  if (!show) return;
  el.innerHTML = `<span>${last ? `No backup for ${days} days.` : 'You haven’t backed up yet.'} Your data only lives on this iPad.</span>
    <span class="banner-actions"><button class="btn small primary" data-b-export>Export now</button>
    <button class="btn small ghost" data-b-later>Tomorrow</button></span>`;
  el.querySelector('[data-b-export]').onclick = async () => { if (await exportBackup()) toast('Backup exported'); };
  el.querySelector('[data-b-later]').onclick = () => setSetting('bannerSnoozedUntil', new Date(Date.now() + 86400000).toISOString());
}

let current = null;
function render() {
  const route = parseRoute();
  const switched = !current || current.settings !== route.settings || current.subj?.id !== route.subj?.id;
  current = route;
  // Switching subject or opening Settings closes any open sheet (e.g. a quiz)
  // so it never shows under the wrong subject's colours.
  if (switched) document.querySelectorAll('dialog[open]').forEach(d => d.close());
  applyTheme(route.subj);
  renderChrome(route);
  const main = $('#main');
  if (route.settings) renderSettings(main);
  else {
    renderDashboard(main, route.subj);
    try { localStorage.setItem(LAST_ROUTE_KEY, `#/${route.subj.id}`); } catch { /* private mode */ }
  }
  if (switched) window.scrollTo(0, 0);
}

/* ---------- Quick add (floating + button) ---------- */
function toggleQuickAdd() {
  const subj = current && current.subj; if (!subj) return;
  const menu = $('#fab-menu');
  menu.hidden = !menu.hidden;
  menu.innerHTML = `
    <button data-q="mistake">Log ${esc(subj.short)} mistake</button>
    <button data-q="photo">Add ${esc(subj.short)} test from photo</button>
    <button data-q="test">Add ${esc(subj.short)} test</button>`;
}

/* ---------- Boot ---------- */
async function boot() {
  window.addEventListener('studyhub:db-blocked', () => window.__studyHubStatus?.('blocked'));
  window.addEventListener('studyhub:updated', () => window.__studyHubStatus?.('updated'));
  try {
    await loadAll();
  } catch (e) {
    $('#main').innerHTML = `<div class="card notice bad"><b>Couldn't open storage.</b><p>${esc(e.message)}</p>
      <p>If you're in a Private tab, open Study Hub in a normal Safari tab.</p></div>`;
    return;
  }
  window.__studyHubBooted = true; // tells the start-up watchdog in index.html we're running
  requestPersistence();

  if (!location.hash) {
    let last = null; try { last = localStorage.getItem(LAST_ROUTE_KEY); } catch { /* ignore */ }
    location.replace(last || `#/${enabledSubjects()[0].id}`);
  }

  window.addEventListener('hashchange', render);
  onChange(render); // any data change re-draws the current page

  $('#settings-btn').addEventListener('click', () => {
    location.hash = current && current.settings ? `#/${enabledSubjects()[0].id}` : '#/settings';
  });
  $('#fab').addEventListener('click', e => { e.stopPropagation(); toggleQuickAdd(); });
  $('#fab-menu').addEventListener('click', e => {
    const q = e.target.closest('[data-q]'); if (!q) return;
    $('#fab-menu').hidden = true;
    const sid = current.subj.id;
    if (q.dataset.q === 'mistake') openMistakeForm(sid);
    else if (q.dataset.q === 'photo') openTestForm(sid, null, null, { pickPhoto: true });
    else openTestForm(sid);
  });
  document.addEventListener('click', e => { if (!e.target.closest('#fab-menu')) $('#fab-menu').hidden = true; });

  render();
}

boot();
