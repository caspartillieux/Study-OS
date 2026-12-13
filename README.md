# Study Hub

An error log and revision dashboard for the IB Diploma and the SAT, built for iPad Safari. It's a plain HTML/CSS/JavaScript web app hosted free on GitHub Pages. Your data stays **on your iPad** (IndexedDB) and is never uploaded.

Live: **https://caspartillieux.github.io/Study-OS/**

- **Subjects:** Biology HL, Psychology HL, Maths AI HL, Geography SL, English Lit & Performance SL, Spanish B SL and the SAT. Each has its own tab and its own page. (Theory of Knowledge and the Extended Essay are set up in `js/config.js` but switched off; set `enabled: true` to bring them back.)
- **One page per subject:** grade → target, key numbers and the exam countdown at the top, then **Today's focus**, the score trend, **Weak spots & mistakes** (breakdown, heatmap and the searchable mistake list) and your tests.
- **SAT page:** your score → target and the SAT date, then **Mistakes**: a box for each official College Board domain (four for Reading and Writing, four for Math) showing its number of open mistakes. Tap a box to see its questions grouped by official skill; tap a question to see its screenshots, your answer and the correct one, what went wrong and how to improve, and to mark it as mastered.
  - **Redo:** try questions again from their screenshots (tap A–D or type the answer), then see the correct answer and Bluebook's explanation. Two right answers at least three days apart master a question; a wrong one starts the count again and brings it back the next day. The page says how many are due.
  - **Practice this skill:** says which filters to choose in the official SAT Suite Question Bank for that skill, with a link to it.
  - **Word list:** words from Words in Context questions (or any others), each with its meaning and an example, linked to the question it came from. **Test yourself** goes through them as flashcards; a word counts as known after you know it twice in a row. Practice tests are taken and scored in Bluebook, so there's no tests list or Today section; each SAT mistake records its **source** (for example "Bluebook practice test 4, Math module 2" or "SAT Suite Question Bank").
- **Today's focus (IB subjects):** up to three topics to work on today, picked from your weak spots (the sub-topics costing you the most marks on mistakes you haven't mastered). For each one: the questions you lost marks on, what the right answer needed, and one thing to do about the main reason you lost them. When one topic stands out it gets more detail. Tick topics off when done; the picks stay the same all day.
- **Ask Claude:** the button at the bottom right. Claude gets the course, your grade and target, the exam date, your weak spots, how you lose marks, your recent tests and every open mistake (question, why you lost it, the correct reasoning) for the subject you're on. Photos aren't sent.
  - *Without an API key (free):* Send opens Claude (the Claude app if it's installed, otherwise claude.ai) with your question and your data in the message, using your own Claude account. Everything is also copied, so if the message box arrives empty, tap it and choose Paste. A link can carry about 14,000 characters: if you have lots of mistakes, the smallest ones are left out (Claude is told how many) and your question is never cut.
  - *With your own Anthropic API key* (Settings → Claude chat): answers appear inside the app, with more room for data (about 40,000 characters). The key is stored only on the iPad, is sent only to Anthropic and is never in backups. Answers in the app need iPadOS 16.4 or later.
- **This week:** the chart button in the header shows the last 7 days: mistakes logged and the marks they cost (knowledge vs technique), mistakes mastered, tests, focus topics done and the biggest weak spots, per subject. Copy or share it, or ask Claude to plan next week from it.
- **Grades and targets:** tap **Edit** on a subject's page, or set them all in Settings. They're shown at the top of each page and given to Claude.
- **Photos:** add a test from a photo of the paper. The score is read **on the iPad** (Tesseract.js, bundled in `vendor/`, so photos are never uploaded) and offered as tap-to-fill suggestions. You can also attach a photo of the question to a mistake.
- **Works offline:** after the first visit, the app is saved on the iPad (a service worker), so it opens and works without a connection. Only Ask Claude needs the internet.
- **Backups:** Settings → Export backup saves a `.json` file to Files/iCloud Drive. Import merges a backup back in and skips duplicates. A paste from Claude that reuses a mistake's id updates that mistake (for example its reason) and keeps its status.
- **Logging from Claude chats:** see [docs/import-schema.md](docs/import-schema.md).

---

## Using it on the iPad

1. Open **https://caspartillieux.github.io/Study-OS/** in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**, and open Study Hub from that icon from now on. It runs full-screen like an app, and Home Screen apps keep their data more reliably than Safari tabs.

> ⚠️ Safari keeps Home Screen app data separate from Safari tab data. Pick one (the Home Screen app is best) and always use that. If you've been using a Safari tab, **Export** there and **Import** in the Home Screen app.

**Updates:** when files change on GitHub, the live site updates within a couple of minutes. The app checks for a new version every time it opens while online: close it fully (swipe it away in the app switcher) and open it again.

## Backups (important)
iPadOS can clear website data that hasn't been used for a long time, and deleting the Home Screen icon deletes its data too. So:
- **Export weekly** (Settings → Export backup → Save to Files → iCloud Drive). The app shows a banner after 7 days without an export.
- **To restore:** Settings → Import file… → pick the backup. Entries already present are skipped. Tick "Also restore exam dates, grades, topic lists and focus history" to bring those back too.

## Publishing changes (GitHub Pages)
The repository is `caspartillieux/Study-OS`; GitHub Pages serves the `main` branch from the root folder.

After changing any file, run `python3 tools/set-version.py` before committing. It stamps every file reference with a new version (so Safari never mixes old and new files, which stops the app at "Loading…") and writes the list of files the service worker saves for offline use.

## Project layout
```
index.html              app shell (header, tabs, containers, start-up watchdog)
manifest.webmanifest    Home Screen app info
sw.js                   service worker: saves the app for offline use (file list written by set-version.py)
css/app.css             all styles (one shared palette: `THEME` in config.js)
js/config.js            subjects, courses, topic lists, error types, exam dates ← edit to add subjects
js/db.js                IndexedDB wrapper
js/model.js             record shapes and dates
js/store.js             in-memory state + save/delete, grades
js/importexport.js      JSON validation, merge-import, export
js/analysis.js          weak-spot ranking, error breakdown, score series
js/week.js              the numbers behind the weekly report
js/redo.js              SAT redo rules: when a question is due, when it's mastered, answer checking
js/charts.js            touch-friendly SVG/HTML charts
js/claudePrompt.js      "Instructions for Claude" text (includes live topic lists)
js/ui.js                small DOM helpers (sheets, toasts, form fields)
js/photos.js            photo compression, on-device text reading, score finder
js/views/dashboard.js   the one-page subject view (puts all sections together)
js/views/today.js       Today's focus
js/views/satmistakes.js SAT domain boxes, skill lists and the question sheet
js/views/satredo.js     SAT redo: one question at a time from its screenshot
js/views/satwords.js    SAT word list and flashcards
js/views/weakspots.js   weak spots: breakdown, heatmap (+ log.js: the mistake list)
js/views/chat.js        Ask Claude (claude.ai link or in-app with an API key)
js/views/report.js      This week
js/views/forms.js       add/edit sheets for tests, mistakes and grades
js/views/settings.js    Settings
vendor/tesseract/       bundled OCR engine + English model (Apache-2.0)
vendor/anthropic/       official Anthropic SDK, bundled for the browser (used only with an API key)
tools/set-version.py    version stamp + offline file list (run before every commit)
docs/import-schema.md   the JSON format for Claude
```

## Adding a subject later
In `js/config.js`:
1. Add an entry to `SUBJECTS` (copy a similar one): `id`, `name`, `short` (tab label), `course`, `exam`, `questionTypes`, `baseline` and `target`. Optional: `aliases` (other names accepted on import), `noun` (e.g. assessments), `gradeHint`, and `features` to switch off sections (the SAT uses `{ tests: false, trend: false, today: false }`).
2. Add its topic list under `DEFAULT_TOPICS` with the same `id` (or type it in Settings later).
3. If it has its own deadline, add it to `DEFAULT_EXAMS` and point the subject's `exam` at it.

That's all. The tabs, forms, filters, import checks, Today, the weekly report and the Claude instructions pick it up automatically.

## Topic lists
The IB topic lists follow the structure of each subject's current IB guide and are marked **unverified** in Settings → Topic lists until you check them against your school's copy of the guide (edit if needed, then tap **Mark as verified**). The SAT list uses the College Board's official digital SAT domains and skills.

## Build status
- **Phase 1 (done):** data model, subject tabs, mistake log with search and filters, quick-add, test list, JSON import/export, Paste JSON, Claude instructions, editable topic lists, exam countdown, backup reminder.
- **Phase 2 (done):** weak-spot heatmap and knowledge-vs-technique breakdown, score-trend charts. (The retest quiz and practice queue from this phase were later removed.)
- **Redesign (done):** one page per subject, add tests and question photos from the camera or photo library, with on-device score reading.
- **Simplified (done):** one calm sage palette, retests and the practice queue removed, weak spots and the mistake log merged, the Ask Claude chat.
- **Phase 3 (done):** all seven subjects, Today's focus (up to three topics with exactly what to work on), a lighter SAT page with sources instead of tests, grades and targets, a fuller Ask Claude, the weekly report and offline support.
- **Next:** polish the layout to match the reference image (not received yet).
