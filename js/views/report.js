/**
 * report.js — "This week": the weekly report, opened from the chart button
 * in the header. For the last 7 days, per subject: mistakes logged and the
 * marks they cost (knowledge vs technique), mistakes mastered, tests,
 * focus topics done, and the biggest weak spots now. Copy or share it, or
 * ask Claude to plan next week from it.
 */
import { GROUP_COLOUR, stackBar } from '../charts.js?v=202612131653';
import { nounFor } from '../config.js?v=202612131653';
import { fmtDate } from '../model.js?v=202612131653';
import { weekSummary, weekText } from '../week.js?v=202612131653';
import { esc, openSheet, closeSheet, toast } from '../ui.js?v=202612131653';
import { openChat, ALL_SUBJECTS, CHAT_ICON } from './chat.js?v=202612131653';

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function openReport() {
  const w = weekSummary();
  const t = w.totals;
  const active = w.rows.filter(r => r.active);
  const quiet = w.rows.filter(r => !r.active);
  const text = weekText(w);

  const subjectCard = r => {
    const lines = [];
    if (r.logged) lines.push(`<b>${plural(r.logged, 'mistake')}</b> logged, ${plural(r.lost, 'mark')} lost`);
    if (r.mastered) lines.push(`<b>${r.mastered}</b> mastered`);
    if (r.tests.length) { const n = r.tests.length === 1 ? nounFor(r.subj).one : nounFor(r.subj).many; lines.push(`${n[0].toUpperCase() + n.slice(1)}: ${r.tests.map(x => `${esc(x.name)}${x.score != null ? ` <b>${esc(x.score)}${x.maxScore && r.subj.kind !== 'sat' ? `/${esc(x.maxScore)}` : ''}</b>` : ''}`).join(', ')}`); }
    if (r.focus.length) lines.push(`Focus topics done: ${r.focus.map(e => esc(e.label)).join(', ')}`);
    lines.push(`Open now: ${plural(r.openCount, 'mistake')} (${plural(r.openMarks, 'mark')})`);
    if (r.spots.length) lines.push(`Biggest weak spots: ${r.spots.map(s => `${esc(s.subtopic || `${s.topic} (general)`)} <span class="muted">−${s.marksLost}</span>`).join(', ')}`);
    return `<section class="report-subj">
      <div class="card-head"><h3>${esc(r.subj.name)}</h3><a class="linkish" href="#/${esc(r.subj.id)}" data-close>Open page</a></div>
      <ul class="plain">${lines.map(l => `<li>${l}</li>`).join('')}</ul>
      ${r.lost ? stackBar([
        { label: 'Knowledge', value: r.knowledge, colour: GROUP_COLOUR.knowledge },
        { label: 'Technique', value: r.technique, colour: GROUP_COLOUR.technique },
      ], { unit: ' marks' }) : ''}
    </section>`;
  };

  openSheet({
    title: 'This week',
    wide: true,
    body: `
      <p class="muted">${esc(fmtDate(w.from))} to ${esc(fmtDate(w.to))}</p>
      <div class="stat-tiles">
        <div><b>${t.logged}</b><span>mistakes logged</span></div>
        <div><b>${t.lost}</b><span>marks lost</span></div>
        <div><b>${t.mastered}</b><span>mastered</span></div>
        <div><b>${t.focus}</b><span>focus topics done</span></div>
      </div>
      ${active.length ? active.map(subjectCard).join('') : `<div class="empty"><p>Nothing logged in the last 7 days.</p>
        <p class="muted">Log mistakes from your marked work and tick off Today’s focus topics: they’ll show up here.</p></div>`}
      ${quiet.length && active.length ? `<p class="muted small">Nothing logged this week: ${quiet.map(r => esc(r.subj.name)).join(', ')}.</p>` : ''}
      <div class="actions">
        <button type="button" class="btn" data-copy>Copy</button>
        ${navigator.share ? '<button type="button" class="btn" data-share>Share…</button>' : ''}
        <button type="button" class="btn primary" data-plan>${CHAT_ICON} Plan next week with Claude</button>
      </div>`,
    onMount: dlg => {
      dlg.querySelector('[data-copy]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(text); toast('Copied'); }
        catch { toast('Couldn’t copy on this device'); }
      });
      dlg.querySelector('[data-share]')?.addEventListener('click', async () => {
        try { await navigator.share({ title: 'Study Hub: my week', text }); }
        catch (e) { if (e && e.name !== 'AbortError') toast('Couldn’t open the share sheet'); }
      });
      dlg.querySelector('[data-plan]').addEventListener('click', () => {
        closeSheet(dlg);
        openChat(ALL_SUBJECTS, 'Using my week in Study Hub, plan my revision for the next 7 days across all my subjects: what to do each day, starting with my biggest weak spots and the nearest deadlines.');
      });
    },
  });
}
