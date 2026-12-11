/**
 * claudePrompt.js — builds the "instructions for Claude" text that Caspar
 * pastes into a normal Claude chat so its output can be imported directly.
 * It includes the live topic lists, so Claude uses the exact names.
 * Keep this in step with docs/import-schema.md.
 */
import { ERROR_TYPES, enabledSubjects, IMPORT_SCHEMA_ID, SAT_DIFFICULTIES } from './config.js?v=202612111944';
import { topicsFor } from './store.js?v=202612111944';
import { todayISO } from './model.js?v=202612111944';

export function claudeInstructions() {
  const subjects = enabledSubjects();
  const topicBlock = subjects.map(s => {
    const t = topicsFor(s.id);
    return `${s.id} (${s.name}) — ${s.kind === 'sat' ? 'topic = domain, subtopic = skill' : 'topic = theme, subtopic = sub-topic'}:\n` +
      t.tree.map(g => `  ${g.topic}: ${g.subtopics.join(' | ')}`).join('\n');
  }).join('\n\n');

  return `You are helping me log exam mistakes into my Study Hub app. When I describe a test or mistakes, reply with ONE JSON code block in exactly this format and nothing inside it except JSON:

{
  "schema": "${IMPORT_SCHEMA_ID}",
  "tests": [
    { "id": "bio-20261120-p1", "subject": "bio", "date": "2026-11-20", "name": "Nov 2026 Bio Paper 1", "score": 28, "maxScore": 40, "grade": "5", "notes": "" }
  ],
  "mistakes": [
    {
      "id": "bio-20261120-p1-q14",
      "testId": "bio-20261120-p1",
      "subject": "bio",
      "questionNumber": "14",
      "marksLost": 2, "marksAvailable": 3,
      "topic": "C Interaction and interdependence",
      "subtopic": "C1.1 Enzymes and metabolism",
      "difficulty": "",
      "questionType": "Paper 2A (short answer)",
      "errorType": "command_term",
      "prompt": "Explain the effect of temperature on enzyme activity (3)",
      "myReason": "I described the graph instead of explaining it.",
      "correctReasoning": "Explain = give reasons: more kinetic energy → more collisions; above optimum the active site denatures.",
      "practiceItems": [
        { "id": "bio-20261120-p1-q14-p1", "type": "custom", "title": "Explain vs describe drill", "content": "Explain why the rate falls above 40 °C. (2)", "markScheme": "Active site changes shape (1); substrate no longer fits / fewer ES complexes (1)" }
      ]
    }
  ],
  "practiceItems": []
}

Rules:
- subject: one of ${subjects.map(s => `"${s.id}"`).join(', ')}.
- Dates: YYYY-MM-DD. Today is ${todayISO()}.
- ids must be unique and stable, so re-importing the same entry is skipped as a duplicate:
  test id = <subject>-<yyyymmdd>-<short-name>; mistake id = <testId>-q<question>; practice id = <mistakeId>-p<n>.
- errorType: one of ${ERROR_TYPES.map(e => `"${e.id}"`).join(', ')}.
- marksLost and marksAvailable are numbers. For SAT questions use 1 and 1.
- SAT mistakes: topic = domain, subtopic = skill, difficulty = ${SAT_DIFFICULTIES.map(d => `"${d}"`).join(' / ')}. SAT tests: score = total out of 1600, maxScore 1600, add "sections": { "math": 690, "rw": 630 }.
- practiceItems type is one of:
  "sat_bank" (title only; the app writes out the College Board Question Bank filter path from the mistake's domain, skill and difficulty),
  "ib_ref" (add "ib": { "session": "May 2024 TZ1", "paper": "2", "question": "3b" }; NEVER include a url),
  "custom" (put the question in "content" and the answer in "markScheme"),
  "youtube" ("url" must be a youtube.com or youtu.be link you are confident exists; otherwise use custom).
- If I send photos of a marked paper or score report, read the question numbers, marks and any examiner comments from them, and ask me about anything you can't read rather than guessing.
- Use the topic and subtopic names EXACTLY as listed below. Leave out fields you don't know rather than guessing. Don't include status; the app sets it (new mistakes start as open).

Topic lists:
${topicBlock}`;
}
