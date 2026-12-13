# Study Hub import schema (`study-hub/v1`)

Study Hub can't be reached by Claude directly. Instead, Claude writes a JSON block, and you paste it into **Settings → Paste JSON from Claude → Check & import**. You can also import a file with **Import file…** (`.json`, or a `.txt`/`.md` file with the JSON inside). Backups made with **Export backup** use the same format.

When you import:
- Everything is **checked first**, and you see a preview of errors, warnings and counts before anything is saved.
- **Duplicates are skipped by `id`.** Pasting the same block twice adds nothing the second time.
- **Updating a saved mistake:** send it again with the same `id` (plus `subject` and `errorType`) and the fields that change, such as `myReason`. The preview lists what will change. The mistake's status (open or mastered), its dates and its test link stay the same. Fields you leave out are kept. Backups made with Export backup never change saved mistakes, so an old backup can't overwrite newer edits.
- Entries with errors are left out. The rest still import.
- Code fences (` ```json … ``` `) and text around the JSON are ignored, so you can paste Claude's whole reply.
- Subjects can be given by id or by name: `"maths"`, `"Maths AI HL"` and `"Mathematics: applications and interpretation"` all work.

## Shape

```json
{
  "schema": "study-hub/v1",
  "tests":    [ Test, ... ],
  "mistakes": [ Mistake, ... ],
  "words":    [ Word, ... ]
}
```

All three lists are optional. Backups made by the app also contain `photos` (images stored as data URLs), `settings` (exam dates, grades, topic lists and the focus history), each SAT mistake's redo history (`redos`), the word list with your progress, and any old `practiceItems`. You never need to write those by hand.

A file can also carry `photos` for mistakes that are already in the app, such as screenshots of SAT questions: `{ "id", "ownerType": "mistake", "ownerId": "<mistake id>", "subject", "dataUrl": "data:image/jpeg;base64,…", "width", "height", "createdAt", "caption" }`. Photos are shown oldest `createdAt` first, with their `caption` underneath. Sending a photo again with the same `id` and a different picture replaces it (backups never replace photos).

**Subject ids:** `bio` (Biology HL), `psych` (Psychology HL), `maths` (Maths AI HL), `geog` (Geography SL), `eng` (English Lit & Performance SL), `span` (Spanish B SL), `sat` (SAT).

### Test

A marked test or paper.

| field | required | example | notes |
|---|---|---|---|
| `id` | yes* | `"bio-20261120-p1"` | `<subject>-<yyyymmdd>-<short-name>` |
| `subject` | yes | `"bio"` | any subject id except `sat` (see below) |
| `date` | yes | `"2026-11-20"` | YYYY-MM-DD |
| `name` | yes | `"Nov 2026 Bio Paper 1"` | |
| `score`, `maxScore` | no | `28`, `40` | numbers |
| `grade` | no | `"5"` | 1–7 |
| `notes` | no | | |

**SAT:** don't send SAT tests. Practice tests are taken and scored in Bluebook, and the SAT page doesn't show tests. (An SAT test is still accepted, with a warning, and kept in your data and backups.)

### Mistake

| field | required | example | notes |
|---|---|---|---|
| `id` | yes* | `"bio-20261120-p1-q14"` | `<testId>-q<question>`, or `<subject>-<source>-q<question>` when there is no test |
| `testId` | no | `"bio-20261120-p1"` | must match a test in this paste or already in the app |
| `source` | SAT | `"Bluebook practice test 4, Math module 2"` | where the question came from, e.g. `"SAT Suite Question Bank"`. Use it instead of `testId` for the SAT |
| `subject` | yes | `"bio"` | |
| `questionNumber` | no | `"14b"` | text |
| `marksLost`, `marksAvailable` | recommended | `2`, `3` | numbers. Use 1 and 1 for SAT questions |
| `topic` | recommended | `"C Interaction and interdependence"` | IB: the guide's topic/theme. SAT: **domain** |
| `subtopic` | recommended | `"C1.1 Enzymes and metabolism"` | IB: sub-topic. SAT: **skill**. If it matches the topic list, the topic is filled in for you; a code alone such as `"C1.1"` or `"4.18"` also works |
| `difficulty` | SAT | `"Hard"` | `Easy` / `Medium` / `Hard` |
| `questionType` | no | `"Paper 2A (short answer)"` | |
| `errorType` | yes | `"command_term"` | see the list below |
| `prompt` | recommended | `"Explain the effect of temperature on enzyme activity (3)"` | the question, or a pointer such as "P1 Q14" |
| `myReason` | no | | why you lost the marks |
| `correctReasoning` | recommended | | what the mark scheme wanted. Today's focus shows it as what the answer **needs**, and Claude uses it. On the SAT page it's shown under **How to improve** |
| `myAnswer` | SAT | `"B"` | the answer you gave (a letter, or the number you entered) |
| `correctAnswer` | SAT | `"C"` | the right answer |

Leave out `status` and `redos`. New mistakes start as **open**; you mark them **mastered** in the app, or redo them (SAT). Redo tries are saved on the mistake as `redos` (`{ at, answer, ok }`) and kept in backups. For redo to check a typed answer, write `correctAnswer` as the number, with other accepted forms in brackets: `"7/2 (or 3.5)"`. For multiple choice, start with the letter: `"C (however,)"`.

**errorType** values. The label text is accepted too.

| id | label | group |
|---|---|---|
| `knowledge_gap` | Knowledge gap | knowledge |
| `misread` | Misread question | technique |
| `command_term` | Command term | technique |
| `careless` | Calculation/careless | technique |
| `time_pressure` | Time pressure | technique |
| `exam_technique` | Exam technique | technique |
| `guessed_correct` | Guessed correct | knowledge |

\* If an `id` is missing, the app makes one from the entry itself (so the same entry pasted twice is still skipped) and shows a warning. Stable ids are still better.

### Word (SAT word list)

Vocabulary to learn, usually from Words in Context questions.

| field | required | example | notes |
|---|---|---|---|
| `word` | yes | `"repudiate"` | the same word again (any capitals) is skipped |
| `meaning` | recommended | `"to reject firmly"` | a short definition |
| `example` | no | `"She repudiated the claim."` | a sentence using the word |
| `mistakeId` | no | `"sat-pt4-rw1-q7"` | the SAT mistake it came from: the word is shown on that question, and the list links back to it |

Sending a word that's already in the list with a different `meaning` or `example` updates it (the preview lists the change). Backups never change saved words.

### Old practice items
Earlier versions had a practice queue. Backups may still contain `practiceItems` (and mistakes may contain nested ones): they're accepted and kept in your data and backups, but no longer shown.

## Instructions for Claude

Use **Settings → Instructions for Claude → Copy** and paste it at the start of a Claude chat. It explains this format with examples, today's date, and your current topic lists for every subject, so Claude uses exactly the names the app knows. The rules it gives Claude:

- Reply with one JSON block, `"schema": "study-hub/v1"`, `tests` and `mistakes`.
- `subject` is one of the ids above; dates are YYYY-MM-DD; ids are stable (as in the tables).
- SAT: no tests; each mistake has a `source`, marks 1 of 1, topic = domain, subtopic = skill, a difficulty, and `myAnswer` / `correctAnswer`.
- SAT vocabulary goes in a top-level `words` list, with `mistakeId` when it came from a question.
- Photos of marked work: read the question numbers, marks and examiner comments, and ask rather than guess.
- Use the topic names exactly as listed, leave out unknown fields, and don't include `status`.

## Topic names

**SAT** (official digital SAT domains → skills):
- Algebra: Linear equations in one variable · Linear functions · Linear equations in two variables · Systems of two linear equations in two variables · Linear inequalities in one or two variables
- Advanced Math: Nonlinear functions · Nonlinear equations in one variable and systems of equations in two variables · Equivalent expressions
- Problem-Solving and Data Analysis: Ratios, rates, proportional relationships, and units · Percentages · One-variable data: Distributions and measures of center and spread · Two-variable data: Models and scatterplots · Probability and conditional probability · Inference from sample statistics and margin of error · Evaluating statistical claims: Observational studies and experiments
- Geometry and Trigonometry: Area and volume · Lines, angles, and triangles · Right triangles and trigonometry · Circles
- Information and Ideas: Central Ideas and Details · Inferences · Command of Evidence
- Craft and Structure: Words in Context · Text Structure and Purpose · Cross-Text Connections
- Expression of Ideas: Rhetorical Synthesis · Transitions
- Standard English Conventions: Boundaries · Form, Structure, and Sense

**IB subjects:** the lists in the app follow the structure of each subject's current IB guide (Biology for first assessment 2025, Psychology 2027, English A: Literature and performance 2026, Maths AI 2021, Geography 2019 and Spanish B 2020). They are marked **unverified** until you check them against your school's copy of each guide in **Settings → Topic lists**. The live list is always the one in the app.
