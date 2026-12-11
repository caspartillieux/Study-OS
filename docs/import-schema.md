# Study Hub import schema (`study-hub/v1`)

Study Hub can't be reached by Claude directly. Instead, Claude writes a JSON block, and you paste it into **Settings → Paste JSON from Claude → Check & import**. You can also import a `.json` file with **Import file…**. Backups made with **Export backup** use the same format.

When you import:
- Everything is **checked first**, and you see a preview of errors, warnings and counts before anything is saved.
- **Duplicates are skipped by `id`.** Pasting the same block twice adds nothing the second time.
- Entries with errors are left out. The rest still import.
- Code fences (` ```json … ``` `) and text around the JSON are ignored, so you can paste Claude's whole reply.

## Shape

```json
{
  "schema": "study-hub/v1",
  "tests":         [ Test, ... ],
  "mistakes":      [ Mistake, ... ],
  "practiceItems": [ PracticeItem, ... ]
}
```

All three lists are optional. Backups made by the app also contain `photos` (images stored as data URLs) and `settings`. You never need to write those by hand.

### Test

| field | required | example | notes |
|---|---|---|---|
| `id` | yes* | `"bio-20261120-p1"` | `<subject>-<yyyymmdd>-<short-name>` |
| `subject` | yes | `"bio"` | `bio` or `sat` (later: `psych`, `maths`, `geog`, `eng`, `span`, `tok`, `ee`) |
| `date` | yes | `"2026-11-20"` | YYYY-MM-DD |
| `name` | yes | `"Nov 2026 Bio Paper 1"` | |
| `score`, `maxScore` | no | `28`, `40` | numbers. For the SAT, `maxScore` is 1600 |
| `grade` | no | `"5"` | IB grade 1–7 |
| `sections` | no | `{ "math": 690, "rw": 630 }` | SAT only |
| `notes` | no | | |

### Mistake

| field | required | example | notes |
|---|---|---|---|
| `id` | yes* | `"bio-20261120-p1-q14"` | `<testId>-q<question>` |
| `testId` | no | `"bio-20261120-p1"` | must match a test in this paste or already in the app |
| `subject` | yes | `"bio"` | |
| `questionNumber` | no | `"14b"` | text |
| `marksLost`, `marksAvailable` | recommended | `2`, `3` | numbers. Use 1 and 1 for SAT questions |
| `topic` | recommended | `"C Interaction and interdependence"` | Biology: theme. SAT: **domain** |
| `subtopic` | recommended | `"C1.1 Enzymes and metabolism"` | Biology: sub-topic. SAT: **skill**. If the subtopic matches the list, the topic is filled in automatically |
| `difficulty` | SAT | `"Hard"` | `Easy` / `Medium` / `Hard` |
| `questionType` | no | `"Paper 2A (short answer)"` | |
| `errorType` | yes | `"command_term"` | see the list below |
| `prompt` | recommended | `"Explain the effect of temperature on enzyme activity (3)"` | shown first in the retest quiz |
| `myReason` | no | | why you lost the marks |
| `correctReasoning` | recommended | | revealed when you tap during a retest |
| `practiceItems` | no | `[ PracticeItem, ... ]` | may be nested here. `mistakeId`, `subject` and the topic are then filled in for you |

Leave out `status`, `nextRetest`, `streak` and `retestHistory`. The app sets these: new mistakes start as **open**, with the first retest 3 days after import.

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

### PracticeItem

| field | required | notes |
|---|---|---|
| `id` | yes* | `<mistakeId>-p<n>` |
| `type` | yes | `sat_bank`, `ib_ref`, `custom` or `youtube` |
| `title` | yes | |
| `subject`, `topic`, `subtopic`, `mistakeId` | top-level items only | nested items inherit these from their mistake |
| `content` | `custom` | the question |
| `markScheme` | `custom` | the answer / mark scheme |
| `ib` | `ib_ref` | `{ "session": "May 2024 TZ1", "paper": "2", "question": "3b" }`. **Never a link**: you open past papers through school. Any url is dropped |
| `url` | `youtube` | must start `https://www.youtube.com/` or `https://youtu.be/` |
| `difficulty` | `sat_bank` | `Easy` / `Medium` / `Hard`. The app writes out the Question Bank path: Assessment SAT → Test → Domain → Skill → Difficulty |
| `done` | no | `true` / `false` |

\* If an `id` is missing, the app makes one from the other fields and shows a warning. Stable ids are still better, because they make duplicate-skipping reliable.

## Instructions for Claude (copy this into your chat)

> The app has a button, **Settings → Instructions for Claude → Copy**, that copies an up-to-date version of this text. That version also lists your current topic names, so use it if you can.

```
You are helping me log exam mistakes into my Study Hub app. When I describe a test or mistakes, reply with ONE JSON code block in exactly this format and nothing inside it except JSON:

{
  "schema": "study-hub/v1",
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
      "correctReasoning": "Explain = give reasons: more kinetic energy → more collisions; above optimum the active site denatures.",
      "practiceItems": [
        { "id": "bio-20261120-p1-q14-p1", "type": "custom", "title": "Explain vs describe drill", "content": "Explain why the rate falls above 40 °C. (2)", "markScheme": "Active site changes shape (1); fewer ES complexes (1)" }
      ]
    }
  ],
  "practiceItems": []
}

Rules:
- subject: "bio" or "sat".
- Dates: YYYY-MM-DD.
- ids must be unique and stable so re-importing is skipped as a duplicate:
  test id = <subject>-<yyyymmdd>-<short-name>; mistake id = <testId>-q<question>; practice id = <mistakeId>-p<n>.
- errorType: one of "knowledge_gap", "misread", "command_term", "careless", "time_pressure", "exam_technique", "guessed_correct".
- marksLost and marksAvailable are numbers. For SAT questions use 1 and 1.
- SAT mistakes: topic = official domain, subtopic = official skill, difficulty = "Easy" / "Medium" / "Hard". SAT tests: score out of 1600, maxScore 1600, plus "sections": { "math": 690, "rw": 630 }.
- practiceItems type is one of:
  "sat_bank" (title only; the app writes out the College Board Question Bank filter path),
  "ib_ref" (add "ib": { "session": "May 2024 TZ1", "paper": "2", "question": "3b" }; NEVER include a url),
  "custom" (question in "content", answer in "markScheme"),
  "youtube" ("url" must be a real youtube.com or youtu.be link you are confident exists; otherwise use custom).
- If I send photos of a marked paper or score report, read the question numbers, marks and any examiner comments from them, and ask me about anything you can't read rather than guessing.
- Use topic/subtopic names exactly as in my topic list. Leave out fields you don't know rather than guessing. Don't include status, streak or retest dates.
```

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

**Biology HL**: these are placeholders from the IB Biology guide (first assessment 2025) and are **unverified**. Check and edit them in Settings. The live list is always the one in the app.
