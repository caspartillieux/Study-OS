/**
 * chat.js — "Ask Claude": a chat panel about your IB subjects and the SAT.
 *
 * Two ways it can answer:
 *  1. No API key (default, free): Send opens claude.ai (or the Claude app,
 *     if it's installed on the iPad) with your question and your data for
 *     that subject, using your own Claude account. The same text is copied
 *     to the clipboard, so if the message box arrives empty you can paste it.
 *  2. With your own Anthropic API key (Settings → Claude chat): answers appear
 *     right here, streamed, using the official Anthropic SDK in vendor/. The key
 *     is stored only on this iPad (never in backups) and sent only to Anthropic.
 *
 * Either way Claude gets the subject's course, grade and target, exam
 * countdown, tests, weak spots, how marks were lost, and the open mistakes
 * themselves (question, your reason, the correct reasoning), as text.
 * Photos, your name and your email are never sent.
 */
import { ERROR_TYPES, enabledSubjects, hasFeature, nounFor } from '../config.js?v=202612131724';
import { state, testsFor, mistakesFor, testById, gradesFor, satWords } from '../store.js?v=202612131724';
import { weakSpots, errorBreakdown } from '../analysis.js?v=202612131724';
import { todayISO, daysBetween, fmtDate } from '../model.js?v=202612131724';
import { weekText } from '../week.js?v=202612131724';
import { esc, openSheet, toast } from '../ui.js?v=202612131724';

const MODEL = 'claude-opus-5-5';
const KEY_STORE = 'studyhub:claudeKey';
const SDK_PATH = '../../vendor/anthropic/anthropic-sdk-1.20.0.js';
/** A claude.ai link carries the prompt in its address. Claude reads about
 *  14,000 characters of it, so the link is kept under this many (encoded). */
const LINK_MAX = 14000;
/** How much data the in-app chat sends (characters, about 10,000 words). */
const APP_BUDGET = 40000;

/** A pseudo-subject for questions across every subject (weekly report). */
export const ALL_SUBJECTS = { id: 'all', name: 'All subjects', short: 'all subjects', kind: 'all' };

/* ---------- API key (on this iPad only) ---------- */
export const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };
export const setKey = k => { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); } catch { /* private mode */ } };

/* ---------- What Claude is told ---------- */
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const etLabel = id => ERROR_TYPES.find(e => e.id === id)?.label || id || 'unknown';
const qRef = m => m.questionNumber ? `${/^\d/.test(m.questionNumber) ? 'Q' : ''}${m.questionNumber}` : '';
const dateOf = m => testById(m.testId)?.date || String(m.createdAt || '').slice(0, 10);

/** Adds lines until the character budget is used up. */
class Lines {
  constructor(budget) { this.budget = budget; this.out = []; this.used = 0; this.full = false; }
  add(line) {
    if (this.full) return false;
    if (this.used + line.length + 1 > this.budget) { this.full = true; return false; }
    this.out.push(line); this.used += line.length + 1; return true;
  }
  toString() { return this.out.join('\n'); }
}

function examLine(subj) {
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  if (!exam) return '';
  if (!exam.date) return `${exam.label}: date not set yet`;
  const days = daysBetween(todayISO(), exam.date);
  return `${exam.label}: ${fmtDate(exam.date)}${days >= 0 ? ` (${days} days away)` : ' (passed)'}`;
}

/**
 * Plain-text summary of one subject, most important first, within `budget`
 * characters: course, grade, exam, weak spots, how marks were lost, tests,
 * then every open mistake (biggest weak spot first), then mastered ones.
 */
export function subjectContext(subj, budget = APP_BUDGET) {
  const L = new Lines(budget);
  const isSat = subj.kind === 'sat';
  const g = gradesFor(subj);
  const ms = mistakesFor(subj.id);
  const open = ms.filter(m => m.status !== 'mastered');
  const mastered = ms.length - open.length;
  const spots = weakSpots(subj.id);
  const eb = errorBreakdown(subj.id, { includeMastered: false });
  const tests = testsFor(subj.id);

  L.add(`Subject: ${subj.name} (${subj.course || subj.name})`);
  L.add(`${subj.baseline?.label || 'Current grade'}: ${g.current || 'not set'}${g.target ? `; target: ${g.target}` : ''}`);
  const ex = examLine(subj); if (ex) L.add(ex);
  if (!ms.length && !tests.length) { L.add('Nothing logged yet for this subject.'); return L.toString(); }

  if (spots.length) {
    L.add(`Weak spots (marks lost on ${open.length} open mistakes, biggest first):`);
    spots.slice(0, 12).forEach((w, i) => L.add(`${i + 1}. ${w.subtopic || w.topic + ' (general)'} [${w.topic}]: -${w.marksLost} over ${w.count} mistake${w.count === 1 ? '' : 's'} (` +
      Object.entries(w.byError).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${etLabel(k)} ${v}`).join(', ') + ')'));
  }
  if (eb.total) L.add(`Open marks lost: ${eb.knowledge} on knowledge, ${eb.technique} on technique. By error type: ` +
    eb.rows.filter(r => r.marks).sort((a, b) => b.marks - a.marks).map(r => `${r.label} ${r.marks}`).join(', ') + '.');

  if (tests.length) {
    const noun = nounFor(subj).many;
    L.add(`${hasFeature(subj, 'tests') ? noun[0].toUpperCase() + noun.slice(1) : 'Older practice tests'} (oldest to newest): ` + tests.slice(-10).map(t =>
      `${t.name} (${t.date}) ${t.score ?? '?'}${t.maxScore && !isSat ? `/${t.maxScore}` : ''}${t.grade ? `, grade ${t.grade}` : ''}${t.sections ? ` [Math ${t.sections.math ?? '?'}, R&W ${t.sections.rw ?? '?'}]` : ''}`).join('; '));
  }

  if (open.length) {
    // Biggest weak spot first, then most marks, then newest.
    const rank = new Map(spots.map((w, i) => [w.key, i]));
    const sorted = open.slice().sort((a, b) =>
      (rank.get(`${a.topic}||${a.subtopic}`) ?? 99) - (rank.get(`${b.topic}||${b.subtopic}`) ?? 99)
      || (Number(b.marksLost) || 0) - (Number(a.marksLost) || 0) || dateOf(b).localeCompare(dateOf(a)));
    L.add(`Open mistakes (${open.length}):`);
    let shown = 0;
    for (const m of sorted) {
      const t = testById(m.testId);
      const where = [qRef(m), t ? `${t.name}, ${t.date}` : m.source].filter(Boolean).join(' in ');
      const line = `- ${m.subtopic || m.topic || 'no topic'}${where ? ` | ${where}` : ''} | ${etLabel(m.errorType)} | lost ${m.marksLost ?? '?'} of ${m.marksAvailable ?? '?'}` +
        (m.difficulty ? ` | ${m.difficulty}` : '') + (m.questionType ? ` | ${m.questionType}` : '') +
        (m.prompt ? ` | question: ${clip(m.prompt, 300)}` : '') +
        (m.myAnswer ? ` | my answer: ${clip(m.myAnswer, 40)}` : '') + (m.correctAnswer ? ` | correct answer: ${clip(m.correctAnswer, 40)}` : '') +
        (m.redos && m.redos.length ? ` | redone ${m.redos.length}x, last ${m.redos[m.redos.length - 1].ok ? 'right' : 'wrong'}` : '') +
        (m.myReason ? ` | why I lost it: ${clip(m.myReason, 220)}` : '') +
        (m.correctReasoning ? ` | correct: ${clip(m.correctReasoning, 300)}` : ' | correct reasoning not written yet');
      if (L.used + line.length + 1 > L.budget - 80) break; // keep room for the note below
      L.add(line);
      shown++;
    }
    if (shown < sorted.length) L.add(`(${sorted.length - shown} more open mistakes not listed: smaller ones.)`);
  }
  if (mastered) L.add(`Mastered: ${mastered} mistake${mastered === 1 ? '' : 's'}.`);

  if (isSat && satWords().length) {
    const ws = satWords();
    const learning = ws.filter(w => !w.known).map(w => w.word), known = ws.filter(w => w.known).map(w => w.word);
    L.add(`Word list for Words in Context: ${learning.length ? `still learning ${clip(learning.join(', '), 400)}` : 'no words left to learn'}${known.length ? `; known ${clip(known.join(', '), 200)}` : ''}.`);
  }
  const focus = state.settings.focus;
  const picks = focus && focus.date === todayISO() && focus.subjects?.[subj.id]?.picks;
  if (picks && picks.length) L.add(`Today's focus topics in the app: ${picks.map(p => p.subtopic || p.topic).join('; ')}.`);
  return L.toString();
}

/** A short summary of every subject plus this week's report (for planning across subjects). */
function allContext(budget) {
  const L = new Lines(budget);
  const subs = enabledSubjects();
  L.add('Each subject now:');
  for (const s of subs) {
    const g = gradesFor(s);
    const open = mistakesFor(s.id).filter(m => m.status !== 'mastered');
    const lost = open.reduce((a, m) => a + (Number(m.marksLost) || 0), 0);
    const spots = weakSpots(s.id).slice(0, 4);
    const last = testsFor(s.id).slice(-1)[0];
    L.add(`${s.name}: ${s.baseline?.label || 'grade'} ${g.current || 'not set'}${g.target ? `, target ${g.target}` : ''}; ` +
      `${open.length} open mistakes (${lost} marks)` +
      (spots.length ? `; weak spots: ${spots.map(w => `${w.subtopic || w.topic} -${w.marksLost}`).join(', ')}` : '') +
      (last && hasFeature(s, 'tests') ? `; latest: ${last.name} ${last.score ?? '?'}${last.maxScore ? `/${last.maxScore}` : ''}` : '') +
      (examLine(s) ? `; ${examLine(s)}` : '') + '.');
  }
  L.add('');
  for (const line of weekText().split('\n')) L.add(line);
  return L.toString();
}

function contextFor(subj, budget) {
  return subj.id === 'all' ? allContext(budget) : subjectContext(subj, budget);
}

/** The instructions, shared by the in-app chat (system prompt, about "the
 *  student") and claude.ai (a message written as "I"). */
function guidance(subj, firstPerson = false) {
  const P = firstPerson
    ? { they: 'I', them: 'me', their: 'my', Their: 'My' }
    : { they: 'they', them: 'them', their: 'their', Their: 'Their' };
  const names = enabledSubjects().map(s => s.name).join(', ');
  const where = subj.id === 'all'
    ? `This chat is about planning and revising across all ${P.their} subjects.`
    : `This chat is about ${subj.name} (${subj.course || subj.name}); assume questions are about it unless ${P.they} say otherwise.`;
  return `${where} ${P.Their} subjects: ${names}.

How to help:
- Teach to the course and guide named above and use the IB command terms correctly (for the SAT: the College Board's digital SAT domains and skills). Be accurate; if you're unsure whether something is on the syllabus, say so.
- Use the data below: tie answers to the weak spots and the reasons marks were lost.
- Be concise and clear: short paragraphs, small lists, worked examples. Use British English.
- Write maths in plain text with symbols such as x², √, ≤, π and ½, not LaTeX (the app can't display LaTeX).
- For practice questions, put the answers or mark scheme at the end under a heading "Answers", so ${P.they} can try first.
- For past papers, point ${P.them} to ${P.their} school's access or the official IBO store. Never link to or suggest unofficial copies of IB past papers. For the SAT, point only to official College Board resources (Bluebook, the SAT Suite Question Bank, Khan Academy's official SAT prep).
- Only the text data below is shared; photos stored in the app are not sent.`;
}

function systemPrompt(subj) {
  return `You are a friendly, expert tutor inside Study Hub, a revision app used by a 16-year-old student in the first year of the IB Diploma (exams May 2028) who is also preparing for the digital SAT, on an iPad.

${guidance(subj)}

Their data from the app (today is ${todayISO()}):
${contextFor(subj, APP_BUDGET)}`;
}

/** The whole message for claude.ai, kept short enough for a link. */
function linkPrompt(subj, q) {
  const head = `I'm a 16-year-old student in the first year of the IB Diploma (exams May 2028), also preparing for the digital SAT. I'm asking from my revision app, Study Hub. Please be my expert tutor.\n\n`;
  const build = budget => `${head}${guidance(subj, true)}\n\nMy data from the app (today is ${todayISO()}):\n${contextFor(subj, budget)}\n\nMy question: ${q}`;
  // Shrink the data (never the question) until the link fits.
  let budget = 11000, text = build(budget);
  while (encodeURIComponent(text).length > LINK_MAX && budget > 500) { budget = Math.floor(budget * 0.85); text = build(budget); }
  return text;
}

/* ---------- Conversations (kept while the app is open) ---------- */
// Per subject: history [{ role, text, content, note, copy }], whether an answer
// is streaming, the text so far, and how to redraw the open panel (if any).
const convos = {};
const convo = sid => (convos[sid] ||= { history: [], busy: false, partial: '', stop: null, redraw: null });

/* ---------- Small, safe markdown → HTML for replies ---------- */
function inline(s) {
  return String(s).split(/(`[^`\n]+`)/g).map(part => {
    if (part.length > 1 && part.startsWith('`') && part.endsWith('`')) return `<code>${esc(part.slice(1, -1))}</code>`;
    return esc(part)
      .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\*\*(?=\S)(.+?)\*\*/g, '<b>$1</b>')
      .replace(/__(?=\S)(.+?)__/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*(?=\S)([^*\n]+?)\*(?!\w)/g, '$1<i>$2</i>');
  }).join('');
}

export function md(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let list = null, para = [], quote = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`); quote = []; } };
  const flushAll = () => { flushPara(); closeList(); flushQuote(); };
  const isRow = l => /^\s*\|.*\|\s*$/.test(l);
  const isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.includes('-');
  const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if (/^\s*```/.test(line)) {                                   // fenced code block
      flushAll();
      const code = [];
      for (i++; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (isRow(line) && i + 1 < lines.length && isSep(lines[i + 1])) { // table
      flushAll();
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      out.push(`<div class="table-wrap"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${
        rows.map(r => `<tr>${head.map((_, j) => `<td>${inline(r[j] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (/^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line)) { // horizontal rule
      flushAll(); out.push('<hr>');
    } else if ((m = line.match(/^\s*#{1,6}\s+(.*?)\s*#*\s*$/))) {     // heading
      flushAll(); out.push(`<h4>${inline(m[1])}</h4>`);
    } else if ((m = line.match(/^\s*>\s?(.*)$/))) {                 // quote
      flushPara(); closeList(); quote.push(m[1]);
    } else if ((m = line.match(/^\s*[-*•+]\s+(.*)$/))) {           // bullet list
      flushPara(); flushQuote();
      if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)$/))) {        // numbered list
      flushPara(); flushQuote();
      if (list !== 'ol') { closeList(); out.push(`<ol${m[1] !== '1' ? ` start="${Number(m[1])}"` : ''}>`); list = 'ol'; }
      out.push(`<li>${inline(m[2])}</li>`);
    } else if (!line.trim()) {
      flushAll();
    } else {
      closeList(); flushQuote(); para.push(line.trim());
    }
  }
  flushAll();
  return out.join('');
}

/* ---------- The panel ---------- */
const SPARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2.5c.4 3.9 1.6 6.3 3.3 7.6 1.4 1.1 3.3 1.6 6.2 1.9-2.9.3-4.8.8-6.2 1.9-1.7 1.3-2.9 3.7-3.3 7.6-.4-3.9-1.6-6.3-3.3-7.6C7.3 12.8 5.4 12.3 2.5 12c2.9-.3 4.8-.8 6.2-1.9C10.4 8.8 11.6 6.4 12 2.5z"/></svg>';
export const CHAT_ICON = SPARK;

function starters(subj) {
  if (subj.id === 'all') return [
    'Make me a revision plan for the next 7 days across all my subjects',
    'Which subject needs the most work right now, and why?',
    'What patterns do you see in my mistakes across subjects?',
  ];
  const top = weakSpots(subj.id)[0];
  const name = top ? (top.subtopic || top.topic) : null;
  if (subj.kind === 'sat') return [
    name ? `Explain ${name} and give me 3 practice questions` : 'What should I focus on first for the SAT?',
    'Make me a 7-day SAT plan from my weak spots',
    'What patterns do you see in my mistakes?',
  ];
  return [
    name ? `Explain ${name} simply, then test me` : `What are the hardest parts of ${subj.name}?`,
    name ? `Give me an exam-style question on ${name}, with the mark scheme` : `Give me an exam-style ${subj.short} question with the mark scheme`,
    'What patterns do you see in my mistakes?',
  ];
}

export function openChat(subj, preset = '') {
  const c = convo(subj.id);
  const hasKey = !!getKey();
  const what = subj.id === 'all' ? 'a summary of every subject' : `your ${esc(subj.short)} data (grades, tests, weak spots and mistakes)`;
  const dlg = openSheet({
    title: subj.id === 'all' ? 'Ask Claude · all subjects' : `Ask Claude · ${subj.short}`,
    body: `
      <div class="chat-mode ${hasKey ? 'on' : ''}">${hasKey
        ? `Answers appear here, using your API key. Claude sees ${what} as text; photos aren’t sent.`
        : `Send opens <b>Claude</b> (the app, or claude.ai) with your question and ${what}, and copies it all so you can paste it if the box is empty. Photos aren’t sent. To get answers right here instead, add an API key in Settings → Claude chat.`}</div>
      <div class="chat-log" aria-live="polite"></div>
      <div class="chips chat-starters"></div>
      <form class="chat-form" autocomplete="off">
        <textarea name="q" rows="2" placeholder="${subj.id === 'all' ? 'Ask about any subject or your plan…' : `Ask about ${esc(subj.short)}…`}" aria-label="Your question"></textarea>
        <div class="chat-actions">
          <button type="button" class="btn ghost small" data-new>New chat</button>
          <span class="spacer"></span>
          <button type="button" class="btn small" data-stop hidden>Stop</button>
          <button type="submit" class="btn primary" data-send>${SPARK} Send</button>
        </div>
      </form>`,
  });
  dlg.classList.add('full', 'chat');
  const log = dlg.querySelector('.chat-log');
  const form = dlg.querySelector('.chat-form');
  const box = form.q;

  const draw = () => {
    const h = c.history;
    log.innerHTML = (h.length || c.busy) ? h.map((m, i) => m.role === 'user'
      ? `<div class="msg me">${esc(m.text)}</div>`
      : `<div class="msg ai">${m.note ? `<p class="muted small">${esc(m.note)}</p>${m.copy ? `<button type="button" class="btn small" data-copy="${i}">Copy again</button>` : ''}` : md(m.text)}</div>`).join('')
      + (c.busy ? `<div class="msg ai">${c.partial ? md(c.partial) : '<span class="typing"><i></i><i></i><i></i></span>'}</div>` : '')
      : `<div class="chat-empty">${SPARK}<p>${subj.id === 'all' ? 'Plan your week, compare subjects, or ask anything.' : `Ask anything about ${esc(subj.name)}: explain a topic, check an answer, make practice questions, or plan your week.`}</p></div>`;
    dlg.querySelector('.chat-starters').innerHTML = (h.length || c.busy) ? '' :
      starters(subj).map(s => `<button type="button" class="chip pick" data-s="${esc(s)}">${esc(s)}</button>`).join('');
    dlg.querySelector('[data-send]').disabled = c.busy;
    dlg.querySelector('[data-stop]').hidden = !c.busy;
    log.scrollTop = log.scrollHeight;
  };
  c.redraw = draw;
  dlg.addEventListener('close', () => { if (c.redraw === draw) c.redraw = null; });
  draw();

  dlg.querySelector('.chat-starters').addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    box.value = b.dataset.s; form.requestSubmit();
  });
  log.addEventListener('click', e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const m = c.history[Number(b.dataset.copy)];
    if (m && m.copy) copyText(m.copy).then(ok => toast(ok ? 'Copied: paste it into Claude' : 'Couldn’t copy. Try again.'));
  });
  dlg.querySelector('[data-new]').addEventListener('click', () => { if (c.busy) return; c.history.length = 0; draw(); box.focus(); });
  dlg.querySelector('[data-stop]').addEventListener('click', () => c.stop && c.stop());
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const q = box.value.trim();
    if (!q || c.busy) return;
    box.value = '';
    if (!getKey()) return sendToClaudeAi(subj, q, c);
    sendInApp(subj, q, c);
  });

  if (preset) box.value = preset;
  setTimeout(() => box.focus(), 300);
}

/* ---------- Clipboard ---------- */
function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => false);
  } catch { /* fall through */ }
  return Promise.resolve(false);
}

/* ---------- Mode 1: open Claude with the question and data ---------- */
function sendToClaudeAi(subj, q, c) {
  const text = linkPrompt(subj, q);
  const fits = encodeURIComponent(text).length <= LINK_MAX;
  // Both happen straight from the tap: Safari allows copying and opening a
  // new tab only during a tap. Copy first, while this page still has focus.
  const copied = copyText(text);
  // (No "noopener" here: with it, window.open always returns null.)
  const w = window.open(fits ? 'https://claude.ai/new?q=' + encodeURIComponent(text) : 'https://claude.ai/new', '_blank');
  if (w) { try { w.opener = null; } catch { /* other origin */ } }
  const opened = !!w;
  const message = ok => !opened
    ? `Nothing opened: Safari may be blocking pop-ups for this site. ${ok ? 'Your question and data are copied: open Claude yourself and paste them.' : 'Tap Copy again, then open Claude and paste.'}`
    : !fits
      ? `Your question is too long to send in a link, so Claude opened with an empty message. ${ok ? 'Tap the message box and choose Paste: it’s all copied.' : 'Come back, tap Copy again, then paste it there.'}`
      : `Sent to Claude with your question and data. If Claude’s message box is empty, ${ok ? 'tap it and choose Paste: it’s all copied.' : 'come back, tap Copy again, then paste it there.'}`;
  c.history.push({ role: 'user', text: q });
  const note = { role: 'assistant', copy: text, note: message(true) };
  c.history.push(note);
  c.redraw && c.redraw();
  copied.then(ok => { if (!ok) { note.note = message(false); c.redraw && c.redraw(); } });
}

/* ---------- Mode 2: answer in the app with the Anthropic SDK ---------- */
let sdk = null;
async function client() {
  if (!sdk) sdk = (await import(SDK_PATH)).default;
  return { A: sdk, api: new sdk({ apiKey: getKey(), dangerouslyAllowBrowser: true, maxRetries: 2 }) };
}

async function sendInApp(subj, q, c) {
  const asked = { role: 'user', text: q, content: q };
  c.history.push(asked);
  c.busy = true; c.partial = '';
  c.redraw && c.redraw();

  let A = null, stream = null, stopped = false;
  c.stop = () => { stopped = true; if (stream) stream.abort(); };
  try {
    const k = await client(); A = k.A;
    if (stopped) throw new A.APIUserAbortError();
    // The API sees the whole conversation; earlier assistant turns go back exactly as received.
    const messages = c.history.filter(h => h.content != null).map(h => ({ role: h.role, content: h.content }));
    stream = k.api.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'medium' },
      cache_control: { type: 'ephemeral' }, // follow-up questions reuse the cached conversation
      // If a safety check declines, the API retries on a fallback model automatically.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: systemPrompt(subj),
      messages,
    });
    for await (const ev of stream) {
      if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
        c.partial += ev.delta.text;
        c.redraw && c.redraw();
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') {
      // Keep the question on screen but don't send the declined turn again.
      asked.content = null;
      c.history.push({ role: 'assistant', note: 'Claude couldn’t answer that one. Try rephrasing the question.' });
    } else {
      const text = final.content.filter(b => b.type === 'text').map(b => b.text).join('') || c.partial;
      c.history.push({ role: 'assistant', text: final.stop_reason === 'max_tokens' ? text + '\n\n*(Answer cut off: ask “continue”.)*' : text, content: final.content });
    }
  } catch (err) {
    if (stopped || (A && err instanceof A.APIUserAbortError)) {
      if (c.partial.trim()) {
        // Keep what arrived so the conversation can carry on from it.
        c.history.push({ role: 'assistant', text: c.partial + '\n\n*(Stopped.)*', content: [{ type: 'text', text: c.partial }] });
      } else {
        asked.content = null;
        c.history.push({ role: 'assistant', note: 'Stopped.' });
      }
    } else {
      // Drop the question from what's sent next time, so it can simply be asked again.
      asked.content = null;
      c.history.push({ role: 'assistant', note: explain(err, A) });
    }
  } finally {
    c.busy = false; c.partial = ''; c.stop = null;
    c.redraw && c.redraw();
  }
}

function explain(err, A) {
  if (!A) return err instanceof SyntaxError
    // The SDK needs a newer Safari (iPadOS 16.4+) than the rest of the app.
    ? 'Answers in the app need iPadOS 16.4 or later. Update the iPad, or remove the API key in Settings to send questions to the Claude app instead.'
    : 'Couldn’t load the chat. Check your connection and try again.';
  const is = name => A[name] && err instanceof A[name];
  if (is('AuthenticationError')) return 'Your API key wasn’t accepted. Check it in Settings → Claude chat.';
  if (is('PermissionDeniedError')) return 'This API key isn’t allowed to use Claude. Check your Anthropic Console account.';
  if (is('EnforcedSpendLimitReachedError') || is('ContractSpendLimitReachedError')) return 'Your monthly spend limit was reached. Raise it in the Anthropic Console (Limits) if you want to keep going.';
  if (is('PaymentRequiredError')) return 'Your Anthropic account needs credit or billing set up. Check the Anthropic Console.';
  if (is('RateLimitError')) return 'Too many requests for now. Wait a minute and try again.';
  if (is('BadRequestError')) return /credit|balance|billing/i.test(err.message) ? 'Your Anthropic account is out of credit. Top up in the Anthropic Console.' : `Request problem: ${err.message}`;
  if (is('OverloadedError')) return 'Claude is very busy right now. Try again in a minute.';
  if (is('APIConnectionTimeoutError')) return 'Claude took too long to answer. Try again.';
  if (is('APIConnectionError')) return navigator.onLine === false ? 'You’re offline. Connect to the internet and try again.' : 'Couldn’t reach Claude. Check your connection and try again.';
  if (is('APIError')) return `Claude had a problem (${err.status || 'error'}). Try again in a moment.`;
  return `Something went wrong: ${err.message || err}`;
}

/** Settings: save or clear the key. */
export function saveKeyFromInput(value) {
  const k = value.trim();
  if (k && !/^sk-ant-/.test(k)) { toast('That doesn’t look like an Anthropic API key (it should start with sk-ant-)'); return false; }
  setKey(k);
  toast(k ? 'Key saved on this iPad' : 'Key removed');
  return true;
}
