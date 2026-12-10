/**
 * charts.js — small, dependency-free charts drawn as SVG/HTML.
 *
 * Design rules (kept deliberately quiet, Apple-Health style):
 *  - thin 2px lines, ≥8px markers, recessive grid, text in text colours
 *  - every chart works by TOUCH: tap or drag on the plot shows a tooltip
 *  - charts redraw at their real pixel size via ResizeObserver, so they
 *    stay crisp when the iPad rotates
 */
import { esc } from './ui.js';
import { fmtDate, parseISO } from './model.js';

/* Sequential blue ramp for the heatmap (light → dark, one hue). */
export const HEAT = ['#f2f6fc', '#dbe8fb', '#b5d1f7', '#80b1f0', '#4a8ee6', '#1f6fd6', '#0f4fa8'];
export function heatColour(v, max) {
  if (!v) return '#f7f7f9'; // empty cell: faint grid
  const i = Math.min(HEAT.length - 1, 1 + Math.floor((v / Math.max(max, 1)) * (HEAT.length - 2) + 0.0001));
  return HEAT[i];
}
export const heatInk = (v, max) => (v && v / Math.max(max, 1) > 0.55 ? '#fff' : 'var(--ink)');

/* One global listener: tapping outside a chart hides its tooltip. */
document.addEventListener('pointerdown', e => {
  document.querySelectorAll('.fig').forEach(f => { if (f._hideTip && !f.contains(e.target)) f._hideTip(); });
}, { capture: true });

/* Two-group colours (validated pair: violet / orange). */
export const GROUP_COLOUR = { knowledge: '#6a4ce2', technique: '#f47230' };

/**
 * Line chart of score over time.
 * @param {HTMLElement} box  an element with a set height (class .fig)
 * @param {{date, y, test}[]} pts
 * @param {{yMin, yMax, unit, target?: {y, label}, fmtTip(p): string}} o
 */
export function lineChart(box, pts, o) {
  box.innerHTML = '<svg role="img"></svg><div class="tip" hidden></div>';
  const svg = box.querySelector('svg');
  const tip = box.querySelector('.tip');
  svg.setAttribute('aria-label', `Score trend: ${pts.map(p => `${fmtDate(p.date)} ${p.y}${o.unit}`).join(', ')}`);
  let geom = null;

  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    const m = { l: 44, r: 16, t: 14, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const t0 = parseISO(pts[0].date).getTime(), t1 = parseISO(pts[pts.length - 1].date).getTime();
    const x = d => pts.length === 1 ? m.l + iw / 2 : m.l + ((parseISO(d).getTime() - t0) / (t1 - t0 || 1)) * iw;
    const y = v => m.t + (1 - (v - o.yMin) / (o.yMax - o.yMin)) * ih;

    // 4 horizontal gridlines with labels
    const ticks = Array.from({ length: 5 }, (_, i) => o.yMin + (i * (o.yMax - o.yMin)) / 4);
    let s = ticks.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="#ececf0"/>
      <text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${Math.round(v)}</text>`).join('');
    // first/last date labels only (keeps the axis calm)
    s += `<text x="${x(pts[0].date)}" y="${H - 8}" text-anchor="${pts.length === 1 ? 'middle' : 'start'}" class="ax">${esc(fmtDate(pts[0].date))}</text>`;
    if (pts.length > 1) s += `<text x="${x(pts[pts.length - 1].date)}" y="${H - 8}" text-anchor="end" class="ax">${esc(fmtDate(pts[pts.length - 1].date))}</text>`;
    // target line
    if (o.target && o.target.y >= o.yMin && o.target.y <= o.yMax) {
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(o.target.y)}" y2="${y(o.target.y)}" stroke="#9a9aa0" stroke-dasharray="4 4"/>
        <text x="${W - m.r}" y="${y(o.target.y) - 6}" text-anchor="end" class="ax">${esc(o.target.label)}</text>`;
    }
    // soft area + line + points
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)},${y(p.y)}`).join('');
    if (pts.length > 1) {
      s += `<path d="${path}L${x(pts[pts.length - 1].date)},${y(o.yMin)}L${x(pts[0].date)},${y(o.yMin)}Z" fill="var(--accent)" opacity=".07"/>`;
      s += `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    s += pts.map(p => `<circle cx="${x(p.date)}" cy="${y(p.y)}" r="4.5" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`).join('');
    // label the latest value directly
    const lp = pts[pts.length - 1];
    s += `<text x="${Math.min(x(lp.date), W - m.r - 4)}" y="${y(lp.y) - 12}" text-anchor="${pts.length === 1 ? 'middle' : 'end'}" class="val">${esc(lp.y)}${esc(o.unit)}</text>`;
    s += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" stroke="#c7c7cc" visibility="hidden"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;
    geom = { W, x, y };
  };

  // Touch/pointer: snap to the nearest test.
  const show = e => {
    if (!geom) return;
    const r = svg.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best = pts[0];
    for (const p of pts) if (Math.abs(geom.x(p.date) - px) < Math.abs(geom.x(best.date) - px)) best = p;
    const cx = geom.x(best.date), cy = geom.y(best.y);
    const cross = svg.querySelector('.cross');
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = o.fmtTip(best);
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.max(4, Math.min(geom.W - tw - 4, cx - tw / 2))}px`;
    tip.style.top = `${Math.max(0, cy - tip.offsetHeight - 14)}px`;
  };
  const hide = () => { tip.hidden = true; svg.querySelector('.cross')?.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) show(e); });
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
  box._hideTip = hide;

  const ro = new ResizeObserver(draw);
  ro.observe(box);
  draw();
}

/**
 * Horizontal stacked bar with a legend underneath (HTML, so it wraps nicely).
 * segs: [{ label, value, colour }]
 */
export function stackBar(segs, { unit = '' } = {}) {
  const total = segs.reduce((a, s) => a + s.value, 0);
  if (!total) return '<p class="muted">Nothing logged yet.</p>';
  return `<div class="stackbar" role="img" aria-label="${esc(segs.map(s => `${s.label} ${s.value}`).join(', '))}">
      ${segs.filter(s => s.value).map(s => `<span style="flex:${s.value};background:${s.colour}"></span>`).join('')}
    </div>
    <div class="legend">${segs.map(s => `<span><i style="background:${s.colour}"></i>${esc(s.label)} <b>${s.value}${esc(unit)}</b> <span class="muted">${Math.round(100 * s.value / total)}%</span></span>`).join('')}</div>`;
}

/** Simple ranked horizontal bars (HTML). rows: [{ label, value, colour, sub }] */
export function hBars(rows, { unit = '' } = {}) {
  const max = Math.max(1, ...rows.map(r => r.value));
  return `<div class="hbars">${rows.map(r => `
    <div class="hbar">
      <span class="hbar-label">${esc(r.label)}${r.sub ? ` <span class="muted">${esc(r.sub)}</span>` : ''}</span>
      <span class="hbar-track"><span style="width:${(100 * r.value) / max}%;background:${r.colour}"></span></span>
      <span class="hbar-val">${r.value}${esc(unit)}</span>
    </div>`).join('')}</div>`;
}
