/**
 * chat.js — "Ask Claude": a small chat panel about your IB subjects and the SAT.
 *
 * Two ways it can answer:
 *  1. No API key (default, free): your question goes to claude.ai in a new tab,
 *     with a short summary of your data in front of it, using your own
 *     Claude account. Nothing is sent anywhere until you tap Send.
 *  2. With your own Anthropic API key (Settings → Claude chat): answers appear
 *     right here, streamed, using the official Anthropic SDK in vendor/. The key
 *     is stored only on this iPad (never in backups) and sent only to Anthropic.
 *
 * Either way Claude sees a summary of the subject: grade/score, target, exam
 * countdown, recent tests, top weak spots and recent mistakes. Your name and
 * email are never included.
 */
import { SUBJECTS, ERROR_TYPES, enabledSubjects } from '../config.js?v=202612111944';
import { state, testsFor, mistakesFor, testById } from '../store.js?v=202612111944';
import { weakSpots, errorBreakdown } from '../analysis.js?v=202612111944';
import { todayISO, daysBetween, fmtDate } from '../model.js?v=202612111944';
import { esc, openSheet, toast } from '../ui.js?v=202612111944';

const MODEL = 'claude-opus-5-5';
const KEY_STORE = 'studyhub:claudeKey';
const SDK_PATH = '../../vendor/anthropic/anthropic-sdk-1.20.0.js';

/* ---------- API key (on this iPad only) ---------- */
export const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; } };
export const setKey = k => { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); } catch { /* private mode */ } };

/* ---------- What Claude is told about you ---------- */
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/** A compact, plain-text summary of one subject. `short` keeps it small enough for a claude.ai link. */
export function subjectContext(subj, { short = false } = {}) {
  const isSat = subj.kind === 'sat';
  const exam = state.settings.exams.find(e => e.id === subj.exam);
  const days = exam?.date ? daysBetween(todayISO(), exam.date) : null;
  const tests = testsFor(subj.id).slice(-(short ? 3 : 6));
  const spots = weakSpots(subj.id).slice(0, short ? 4 : 8);
  const eb = errorBreakdown(subj.id, { includeMastered: false });
  const recent = mistakesFor(subj.id).filter(m => m.status !== 'mastered')
    .sort((a, b) => (testById(b.testId)?.date || b.createdAt).localeCompare(testById(a.testId)?.date || a.createdAt))
    .slice(0, short ? 3 : 12);

  const lines = [`Subject: ${subj.name}${isSat ? ' (digital SAT)' : ' (IB Diploma, first year; exams May 2028)'}`];
  if (subj.baseline?.value) lines.push(`${subj.baseline.label}: ${subj.baseline.value}${subj.target?.value ? ` · target ${subj.target.value}` : ''}`);
  if (days != null && days >= 0) lines.push(`${exam.label}: ${fmtDate(exam.date)} (${days} days away)`);
  if (tests.length) lines.push('Recent tests: ' + tests.map(t => `${t.name} (${t.date}) ${t.score ?? '?'}${t.maxScore && !isSat ? `/${t.maxScore}` : ''}${t.grade ? ` grade ${t.grade}` : ''}${t.sections ? ` [Math ${t.sections.math ?? '?'}, R&W ${t.sections.rw ?? '?'}]` : ''}`).join('; '));
  if (spots.length) lines.push('Weak spots (marks lost on open mistakes): ' + spots.map(w => `${w.subtopic || w.topic} (${w.topic}) −${w.marksLost}`).join('; '));
  if (eb.total) lines.push(`Marks lost: ${eb.knowledge} on knowledge, ${eb.technique} on technique. By type: ` +
    eb.rows.filter(r => r.marks).sort((a, b) => b.marks - a.marks).map(r => `${r.label} ${r.marks}`).join(', '));
  if (recent.length) {
    lines.push('Recent open mistakes:');
    for (const m of recent) {
      const et = ERROR_TYPES.find(e => e.id === m.errorType)?.label || m.errorType;
      lines.push(`- ${m.subtopic || m.topic || 'no topic'} · ${et} · −${m.marksLost}` +
        (m.prompt ? ` · Q: ${clip(m.prompt, short ? 80 : 200)}` : '') +
        (!short && m.myReason ? ` · my reason: ${clip(m.myReason, 160)}` : '') +
        (!short && m.correctReasoning ? ` · correct: ${clip(m.correctReasoning, 200)}` : ''));
    }
  }
  if (!tests.length && !recent.length) lines.push('No tests or mistakes logged yet.');
  return lines.join('\n');
}

function systemPrompt(subj) {
  const others = enabledSubjects().filter(s => s.id !== subj.id).map(s => s.name).join(', ');
  const later = SUBJECTS.filter(s => !s.enabled).map(s => s.name).join(', ');
  return `You are a friendly, expert tutor inside Study Hub, a revision app used by a 16-year-old IB Diploma student (first year, exams May 2028) who is also preparing for the digital SAT. They use an iPad.

You are on their ${subj.name} page, so assume questions are about ${subj.name} unless they say otherwise. They also study ${others || 'other subjects'}${later ? `, and later ${later}` : ''}; help with those too if asked.

How to help:
- Teach to the current IB Diploma subject guide and command terms (for the SAT: the College Board's digital SAT domains and skills). Be accurate; if you are unsure whether something is on the syllabus, say so.
- Use their data below: link answers to their weak spots and the reasons they lost marks.
- Be concise and clear. Short paragraphs, small lists, worked examples. Use British English.
- When you give practice questions, put the answers or mark scheme at the end under a heading "Answers", so they can try first.
- For past papers, point them to their school's access or the official IBO store. Never link to or suggest unofficial copies of IB past papers. For the SAT, point only to official College Board resources (Bluebook, the SAT Suite Question Bank, Khan Academy's official SAT prep).

Their ${subj.name} data (today is ${todayISO()}):
${subjectContext(subj)}`;
}

/* ---------- Conversation state (kept while the app is open) ---------- */
const convos = {}; // subject id -> [{ role, content, text, note }]

/* ---------- Tiny, safe markdown → HTML for replies ---------- */
function md(src) {
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(src).split('\n')) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^#{1,6}\s+(.*)/))) { closeList(); out.push(`<h4>${inline(m[1])}</h4>`); }
    else if (!line.trim()) { closeList(); }
    else { closeList(); out.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  return out.join('');
}

/* ---------- The panel ---------- */
const SPARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2.5c.4 3.9 1.6 6.3 3.3 7.6 1.4 1.1 3.3 1.6 6.2 1.9-2.9.3-4.8.8-6.2 1.9-1.7 1.3-2.9 3.7-3.3 7.6-.4-3.9-1.6-6.3-3.3-7.6C7.3 12.8 5.4 12.3 2.5 12c2.9-.3 4.8-.8 6.2-1.9C10.4 8.8 11.6 6.4 12 2.5z"/></svg>';
export const CHAT_ICON = SPARK;

function starters(subj) {
  const top = weakSpots(subj.id)[0];
  const name = top ? (top.subtopic || top.topic) : null;
  return subj.kind === 'sat' ? [
    name ? `Explain ${name} and give me 3 practice questions` : 'What should I focus on first for the SAT?',
    'Make me a 7-day SAT plan from my weak spots',
    'What patterns do you see in my mistakes?',
  ] : [
    name ? `Explain ${name} simply, then test me` : `What are the hardest parts of ${subj.name}?`,
    `Give me a 6-mark exam question on my weakest topic, with a mark scheme`,
    'What patterns do you see in my mistakes?',
  ];
}

export function openChat(subj, preset = '') {
  const hasKey = !!getKey();
  const history = convos[subj.id] ||= [];
  const dlg = openSheet({
    title: `Ask Claude · ${subj.short}`,
    body: `
      <div class="chat-mode ${hasKey ? 'on' : ''}">${hasKey
        ? `Answers appear here, using your API key. Claude sees a summary of your ${esc(subj.short)} data.`
        : `Send opens <b>claude.ai</b> in a new tab with your question and a summary of your ${esc(subj.short)} data. To chat right here instead, add an API key in Settings → Claude chat.`}</div>
      <div class="chat-log" aria-live="polite"></div>
      <div class="chips chat-starters"></div>
      <form class="chat-form" autocomplete="off">
        <textarea name="q" rows="2" placeholder="Ask about ${esc(subj.short)}…" aria-label="Your question"></textarea>
        <div class="chat-actions">
          <button type="button" class="btn ghost small" data-new>New chat</button>
          <span class="spacer"></span>
          <button type="submit" class="btn primary">${SPARK} Send</button>
        </div>
      </form>`,
  });
  dlg.classList.add('full', 'chat');
  const log = dlg.querySelector('.chat-log');
  const form = dlg.querySelector('.chat-form');
  const box = form.q;
  let busy = false;

  const draw = () => {
    log.innerHTML = history.length ? history.map(h => h.role === 'user'
      ? `<div class="msg me">${esc(h.text)}</div>`
      : `<div class="msg ai">${h.note ? `<p class="muted small">${esc(h.note)}</p>` : md(h.text)}</div>`).join('')
      : `<div class="chat-empty">${SPARK}<p>Ask anything about ${esc(subj.name)}: explain a topic, check an answer, make practice questions, or plan your week.</p></div>`;
    dlg.querySelector('.chat-starters').innerHTML = history.length ? '' :
      starters(subj).map(s => `<button type="button" class="chip pick" data-s="${esc(s)}">${esc(s)}</button>`).join('');
    log.scrollTop = log.scrollHeight;
  };
  draw();

  dlg.querySelector('.chat-starters').addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    box.value = b.dataset.s; form.requestSubmit();
  });
  dlg.querySelector('[data-new]').addEventListener('click', () => { if (busy) return; history.length = 0; draw(); box.focus(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const q = box.value.trim();
    if (!q || busy) return;
    box.value = '';
    if (!getKey()) return sendToClaudeAi(subj, q, history, draw);
    sendInApp(subj, q, history, draw, log, form, b => { busy = b; });
  });

  if (preset) { box.value = preset; }
  setTimeout(() => box.focus(), 300);
}

/* ---------- Mode 1: open claude.ai with the question ---------- */
function sendToClaudeAi(subj, q, history, draw) {
  const text = `I'm revising with my study app. Here's a summary of my ${subj.name} data:\n\n${subjectContext(subj, { short: true })}\n\n` +
    `Please help as an expert ${subj.kind === 'sat' ? 'digital SAT' : 'IB Diploma'} tutor. Be concise, use British English, and put answers to any practice questions at the end. Don't link to unofficial past papers.\n\nMy question: ${q}`;
  // Opened straight from the tap, so Safari doesn't block it.
  const w = window.open('https://claude.ai/new?q=' + encodeURIComponent(text.slice(0, 6000)), '_blank', 'noopener');
  history.push({ role: 'user', text: q });
  history.push({ role: 'assistant', note: w === null
    ? 'Safari blocked the new tab. Allow pop-ups for this site, or add an API key in Settings to chat here.'
    : 'Opened in claude.ai in a new tab, with a summary of your data. Come back here any time.' });
  draw();
}

/* ---------- Mode 2: answer in the app with the Anthropic SDK ---------- */
let sdk = null;
async function client() {
  if (!sdk) sdk = (await import(SDK_PATH)).default;
  return { Anthropic: sdk, api: new sdk({ apiKey: getKey(), dangerouslyAllowBrowser: true, maxRetries: 2 }) };
}

async function sendInApp(subj, q, history, draw, log, form, setBusy) {
  setBusy(true);
  form.querySelector('[type=submit]').disabled = true;
  history.push({ role: 'user', text: q, content: q });
  draw();
  const bubble = document.createElement('div');
  bubble.className = 'msg ai';
  bubble.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  log.appendChild(bubble); log.scrollTop = log.scrollHeight;

  let text = '';
  let Anthropic;
  try {
    const c = await client(); Anthropic = c.Anthropic;
    // The API sees the whole conversation; earlier assistant turns are sent back exactly as received.
    const messages = history.filter(h => h.content != null).map(h => ({ role: h.role, content: h.content }));
    const stream = c.api.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'medium' },
      // If a safety check declines, the API retries on a fallback model automatically.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: systemPrompt(subj),
      messages,
    });
    for await (const ev of stream) {
      if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
        text += ev.delta.text;
        bubble.innerHTML = md(text);
        log.scrollTop = log.scrollHeight;
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') {
      // Keep the question on screen but don't send the declined turn again.
      const asked = history.findLast(h => h.role === 'user'); if (asked) asked.content = null;
      history.push({ role: 'assistant', note: 'Claude couldn’t answer that one. Try rephrasing the question.' });
    } else {
      if (final.stop_reason === 'max_tokens') text += '\n\n*(Answer cut off: ask “continue”.)*';
      history.push({ role: 'assistant', text, content: final.content });
    }
  } catch (err) {
    history.pop(); // drop the question so it can be re-sent
    history.push({ role: 'user', text: q });
    history.push({ role: 'assistant', note: explain(err, Anthropic) });
  } finally {
    setBusy(false);
    form.querySelector('[type=submit]').disabled = false;
    draw();
  }
}

function explain(err, A) {
  if (A && err instanceof A.AuthenticationError) return 'Your API key wasn’t accepted. Check it in Settings → Claude chat.';
  if (A && err instanceof A.PermissionDeniedError) return 'This API key isn’t allowed to use Claude. Check your Anthropic Console account.';
  if (A && err instanceof A.RateLimitError) return 'Too many requests, or your spend limit was reached. Wait a minute and try again.';
  if (A && err instanceof A.BadRequestError) return /credit|balance|billing/i.test(err.message) ? 'Your Anthropic account is out of credit. Top up in the Anthropic Console.' : `Request problem: ${err.message}`;
  if (A && err instanceof A.APIConnectionError) return navigator.onLine === false ? 'You’re offline. Connect to the internet and try again.' : 'Couldn’t reach Claude. Check your connection and try again.';
  if (A && err instanceof A.APIError) return `Claude had a problem (${err.status || 'error'}). Try again in a moment.`;
  if (!A) return 'Couldn’t load the chat. Check your connection and try again.';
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
