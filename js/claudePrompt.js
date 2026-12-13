/**
 * claudePrompt.js — builds the "instructions for Claude" text that Caspar
 * pastes into a normal Claude chat so its output can be imported directly.
 * It includes the live topic lists, so Claude uses the exact names.
 * Keep this in step with docs/import-schema.md.
 */
import { ERROR_TYPES, enabledSubjects, IMPORT_SCHEMA_ID, SAT_DIFFICULTIES, hasFeature, nounFor } from './config.js?v=202612131730';
import { topicsFor } from './store.js?v=202612131730';
import { todayISO } from './model.js?v=202612131730';

export function claudeInstructions() {
  const subjects = enabledSubjects();
  const noTests = subjects.filter(s => !hasFeature(s, 'tests'));
  const renamed = subjects.filter(s => s.noun && hasFeature(s, 'tests'));
  const topicBlock = subjects.map(s => {
    const t = topicsFor(s.id);
    return `${s.id} (${s.name}) — ${s.kind === 'sat' ? 'topic = domain, subtopic = skill' : 'topic = theme, subtopic = sub-topic'}:\n` +
      t.tree.map(g => `  ${g.topic}: ${g.subtopics.join(' | ')}`).join('\n');
  }).join('\n\n');

  return `You are helping me log exam mistakes into my Study Hub app. When I describe a marked test or mistakes, reply with ONE JSON code block in exactly this format and nothing inside it except JSON:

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
      "questionType": "Paper 2A (short answer)",
      "errorType": "command_term",
      "prompt": "Explain the effect of temperature on enzyme activity (3)",
      "myReason": "I described the graph instead of explaining it.",
      "correctReasoning": "Explain = give reasons: more kinetic energy → more collisions; above the optimum the active site denatures."
    },
    {
      "id": "sat-bluebook4-m2-q7",
      "subject": "sat",
      "source": "Bluebook practice test 4, Math module 2",
      "questionNumber": "7",
      "marksLost": 1, "marksAvailable": 1,
      "topic": "Advanced Math",
      "subtopic": "Nonlinear functions",
      "difficulty": "Hard",
      "questionType": "Student-produced response",
      "errorType": "careless",
      "prompt": "Find the minimum value of the quadratic",
      "myAnswer": "B",
      "correctAnswer": "D",
      "myReason": "Read the y-intercept instead of the vertex.",
      "correctReasoning": "Complete the square or use x = -b/2a, then substitute to get the minimum."
    }
  ]
}

Rules:
- subject: one of ${subjects.map(s => `"${s.id}"`).join(', ')}.
- Dates: YYYY-MM-DD. Today is ${todayISO()}.
- ids must be unique and stable, so re-importing the same entry is skipped as a duplicate:
  test id = <subject>-<yyyymmdd>-<short-name>; mistake id = <testId>-q<question> (or <subject>-<source>-q<question> when there is no test).
- To change a mistake that is already in the app (for example to add why I lost the mark), send it again with the same id, errorType, and only the fields that change. The app updates it and keeps its status. Never include status.
- errorType: one of ${ERROR_TYPES.map(e => `"${e.id}"`).join(', ')}.
- marksLost and marksAvailable are numbers.
${noTests.length ? `- ${noTests.map(s => s.id).join(', ')}: don't create tests (practice tests are scored in Bluebook). For each mistake, put where the question came from in "source", e.g. "Bluebook practice test 4, Math module 2" or "SAT Suite Question Bank". Use marksLost 1 and marksAvailable 1.
` : ''}- SAT mistakes: myAnswer = the answer I gave and correctAnswer = the right one (a letter, or the number for a student-produced response, with other accepted forms in brackets, e.g. "7/2 (or 3.5)"). topic = domain, subtopic = skill, difficulty = ${SAT_DIFFICULTIES.map(d => `"${d}"`).join(' / ')}.
${renamed.length ? `- ${renamed.map(s => s.id).join(', ')}: a "test" is a marked ${nounFor(renamed[0]).one} (for example an essay draft or an exhibition), with the mark as score and maxScore (for example 6 out of 10). Use the criterion or skill as the topic.
` : ''}- SAT vocabulary: to add words to my word list, include a top-level "words" list: [{ "word": "repudiate", "meaning": "to reject firmly", "example": "She repudiated the claim.", "mistakeId": "<id of the mistake it came from, if any>" }]. A word already in the list is updated only if its meaning or example changes.
- If I send photos of a marked paper or score report, read the question numbers, marks and any examiner comments from them, and ask me about anything you can't read rather than guessing.
- Use the topic and subtopic names EXACTLY as listed below. Leave out fields you don't know rather than guessing. Don't include status; the app sets it (new mistakes start as open).

Topic lists:
${topicBlock}`;
}
