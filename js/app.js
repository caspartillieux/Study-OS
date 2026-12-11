/**
 * app.js — starts the app: loads data, draws the header and subject tabs,
 * and shows either a subject's one-page dashboard or Settings. Also opens
 * the weekly report and registers the service worker (offline use).
 *
 * URL hash format:  #/bio   #/maths   #/sat   #/settings
 * (Old links such as #/bio/log still work: they open the Biology page.)
 */
import { enabledSubjects, subjectById, EXPORT_REMINDER_DAYS, THEME } from './config.js?v=202612112116';
import { loadAll, onChange, state, hasAnyData, setSetting } from './store.js?v=202612112116';
import { requestPersistence } from './db.js?v=202612112116';
import { esc, $, toast } from './ui.js?v=202612112116';
import { exportBackup } from './importexport.js?v=202612112116';
import { renderDashboard } from './views/dashboard.js?v=202612112116';
import { renderSettings } from './views/settings.js?v=202612112116';
import { openChat, CHAT_ICON } from './views/chat.js?v=202612112116';
import { openReport } from './views/report.js?v=202612112116';

/* ---------- Routing ---------- */
const LAST_ROUTE_KEY = 'studyhub:lastRoute';

function parseRoute() {
  const [, a] = (location.hash || '').split('/');
  if (a === 'settings') return { settings: true };
  const s = subjectById(a);
  return { subj: s && s.enabled ? s : enabledSubjects()[0] };
}

/* ---------- Theme: one calm palette for every subject ---------- */
function applyTheme() {
  const t = THEME;
  const r = document.documentElement.style;
  r.setProperty('--accent', t.accent);
  r.setProperty('--hero-from', t.from);
  r.setProperty('--hero-to', t.to);
  r.setProperty('--tint', t.tint);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.tint);
}

/* ---------- Rendering ---------- */
function renderChrome(route) {
  $('#settings-btn').classList.toggle('on', !!route.settings);
  const tabs = $('#subject-tabs');
  tabs.innerHTML = enabledSubjects().map(s => {
    const on = route.subj && route.subj.id === s.id;
    return `<a role="tab" href="#/${s.id}" class="subject-tab ${on ? 'on' : ''}" aria-selected="${on}" title="${esc(s.name)}">${esc(s.short)}</a>`;
  }).join('');
  // Nine subjects don't all fit in portrait: keep the current one in view.
  const on = tabs.querySelector('.on');
  if (on) {
    const r = on.getBoundingClientRect(), tr = tabs.getBoundingClientRect();
    tabs.scrollLeft += (r.left + r.width / 2) - (tr.left + tr.width / 2);
  }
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
  // Switching subject or opening Settings closes any open sheet, so a form
  // or chat never stays open under the wrong subject.
  if (switched) document.querySelectorAll('dialog[open]').forEach(d => d.close());
  applyTheme();
  renderChrome(route);
  const main = $('#main');
  if (route.settings) renderSettings(main);
  else {
    renderDashboard(main, route.subj);
    try { localStorage.setItem(LAST_ROUTE_KEY, `#/${route.subj.id}`); } catch { /* private mode */ }
  }
  if (switched) window.scrollTo(0, 0);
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
    let last = null; try { last = localStorage.getItem(LAST_ROUTE_KEY); } catch { /* ignore */ }
    location.hash = current && current.settings ? (last || `#/${enabledSubjects()[0].id}`) : '#/settings';
  });
  $('#report-btn').addEventListener('click', openReport);
  // Floating button: Ask Claude about the subject you're on.
  $('#fab').innerHTML = CHAT_ICON + '<span>Ask Claude</span>';
  $('#fab').addEventListener('click', () => current?.subj && openChat(current.subj));

  render();
  registerServiceWorker();
}

/* ---------- Offline: the service worker (sw.js) keeps a copy of the app ---------- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  // After the page has loaded, so it never slows down start-up.
  const go = () => navigator.serviceWorker.register('sw.js').catch(() => { /* still works online */ });
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
}

boot();
