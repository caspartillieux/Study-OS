/**
 * app.js — starts the app: loads data, draws the header, subject tabs and
 * section tabs, and routes between screens.
 *
 * URL hash format:  #/bio/log   #/sat/overview   #/settings
 */
import { enabledSubjects, subjectById, EXPORT_REMINDER_DAYS } from './config.js';
import { loadAll, onChange, state, hasAnyData, setSetting } from './store.js';
import { requestPersistence } from './db.js';
import { esc, $, toast } from './ui.js';
import { exportBackup } from './importexport.js';
import { renderOverview } from './views/overview.js';
import { renderLog } from './views/log.js';
import { renderSettings, countdownText } from './views/settings.js';
import { openMistakeForm, openTestForm } from './views/forms.js';

/** Section tabs shown under the subject tabs. */
const SECTIONS = [
  { id: 'overview', label: 'Overview',   render: renderOverview },
  { id: 'weak',     label: 'Weak spots', render: comingSoon('Weak spots', 'A topic heatmap ranked by marks lost, plus knowledge vs technique errors.') },
  { id: 'retest',   label: 'Retest',     render: comingSoon('Retest quiz', 'Tap through mistakes that are due: prompt first, then reveal the correct reasoning.') },
  { id: 'practice', label: 'Practice',   render: comingSoon('Practice queue', 'Practice items attached to each weak spot, with the exact Question Bank filter path for SAT.') },
  { id: 'log',      label: 'Mistake log', render: renderLog },
];

function comingSoon(title, text) {
  return root => { root.innerHTML = `<div class="card empty"><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p><p class="chip">Coming in Phase 2</p></div>`; };
}

/* ---------- Routing ---------- */
const LAST_ROUTE_KEY = 'studyhub:lastRoute';

function parseRoute() {
  const [, a, b] = (location.hash || '').split('/');
  if (a === 'settings') return { settings: true };
  const subjects = enabledSubjects();
  const subj = subjectById(a) && subjectById(a).enabled ? subjectById(a) : subjects[0];
  const sec = SECTIONS.find(s => s.id === b) || SECTIONS[0];
  return { subj, sec };
}
export function go(hash) { if (location.hash !== hash) location.hash = hash; else render(); }

/* ---------- Rendering ---------- */
function renderChrome(route) {
  const subjects = enabledSubjects();
  // Countdown chip: the exam of the selected subject.
  const examId = route.subj ? route.subj.exam : 'ib';
  const exam = state.settings.exams.find(e => e.id === examId);
  $('#countdown').innerHTML = exam ? `<span>${esc(exam.label.replace(/ \(.*\)/, ''))}</span> <b>${esc(countdownText(exam.date))}</b>` : '';
  $('#settings-btn').classList.toggle('on', !!route.settings);

  $('#subject-tabs').innerHTML = subjects.map(s => `
    <a role="tab" href="#/${s.id}/${route.sec ? route.sec.id : 'overview'}" class="subject-tab ${route.subj && route.subj.id === s.id ? 'on' : ''}"
       aria-selected="${route.subj && route.subj.id === s.id}" style="--dot:${s.colour || 'var(--accent)'}">
      <span class="dot"></span>${esc(s.name)}</a>`).join('');

  $('#section-tabs').hidden = !!route.settings;
  if (route.subj) {
    $('#section-tabs').innerHTML = SECTIONS.map(s =>
      `<a role="tab" href="#/${route.subj.id}/${s.id}" class="${s.id === route.sec.id ? 'on' : ''}" aria-selected="${s.id === route.sec.id}">${esc(s.label)}</a>`).join('');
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
  current = route;
  renderChrome(route);
  const main = $('#main');
  if (route.settings) renderSettings(main);
  else {
    route.sec.render(main, route.subj);
    try { localStorage.setItem(LAST_ROUTE_KEY, location.hash); } catch { /* private mode */ }
  }
}

/* ---------- Quick add (floating + button) ---------- */
function quickAdd() {
  const subj = current && current.subj; if (!subj) return;
  const menu = $('#fab-menu');
  menu.hidden = !menu.hidden;
  menu.innerHTML = `<button data-q="mistake">Log ${esc(subj.short)} mistake</button><button data-q="test">Add ${esc(subj.short)} test</button>`;
}

/* ---------- Boot ---------- */
async function boot() {
  try {
    await loadAll();
  } catch (e) {
    $('#main').innerHTML = `<div class="card notice bad"><b>Couldn't open storage.</b><p>${esc(e.message)}</p>
      <p>If you're in a Private tab, open Study Hub in a normal Safari tab.</p></div>`;
    return;
  }
  requestPersistence();

  if (!location.hash) {
    let last = null; try { last = localStorage.getItem(LAST_ROUTE_KEY); } catch { /* ignore */ }
    location.replace(last || `#/${enabledSubjects()[0].id}/overview`);
  }

  window.addEventListener('hashchange', render);
  onChange(render); // any data change re-draws the current screen

  $('#settings-btn').addEventListener('click', () => go(current && current.settings ? `#/${enabledSubjects()[0].id}/overview` : '#/settings'));
  $('#fab').addEventListener('click', e => { e.stopPropagation(); quickAdd(); });
  $('#fab-menu').addEventListener('click', e => {
    const q = e.target.closest('[data-q]'); if (!q) return;
    $('#fab-menu').hidden = true;
    if (q.dataset.q === 'mistake') openMistakeForm(current.subj.id); else openTestForm(current.subj.id);
  });
  document.addEventListener('click', e => { if (!e.target.closest('#fab-menu')) $('#fab-menu').hidden = true; });

  render();
}

boot();
