# Study Hub

An error log and revision dashboard for IB Biology HL and the SAT, built for iPad Safari. It's a plain HTML/CSS/JavaScript web app hosted free on GitHub Pages. Your data stays **on your iPad** (IndexedDB) and is never uploaded.

- **Subjects:** Biology HL and SAT. More subjects are a config change in `js/config.js` (set `enabled: true`).
- **Backups:** Settings → Export backup saves a `.json` file to Files/iCloud Drive. Import merges a backup back in and skips duplicates.
- **Logging from Claude chats:** see [docs/import-schema.md](docs/import-schema.md).
- **One page per subject:** pick Biology or SAT at the top. Everything for that subject is on one scrolling page: score hero, **Today** to-do list, trend chart, **Weak spots & mistakes** (breakdown, heatmap and the searchable mistake list together) and tests.
- **Today:** each day the app writes a short to-do list from your data: the weak spots to focus on (rotating through your top few), one technique drill, mistakes that still need their correct reasoning, and practice items imported from Claude. Tick things off, or add your own tasks.
- **Ask Claude:** the button at the bottom right opens a chat that knows your grades, weak spots and recent mistakes for the subject you're on. Without an API key it opens claude.ai in a new tab with your question and a short summary (free, uses your Claude account). With your own Anthropic API key (Settings → Claude chat) the answers appear inside the app; the key is stored only on the iPad and is never in backups.
- **Photos:** add a test from a photo of the paper or a screenshot of the SAT score report. The score is read **on the iPad** (Tesseract.js, bundled in `vendor/`, so it works offline and photos are never uploaded) and offered as tap-to-fill suggestions. You can also attach a photo of the question to a mistake.

---

## Deploy it from your iPad (step by step)

You only need Safari and a free GitHub account. No laptop and no terminal.

### 1. Make a GitHub account
1. In Safari, go to **github.com** and tap **Sign up**. Follow the steps and verify your email.

### 2. Create the repository
1. Tap your profile picture (top right) → **Your repositories** → **New**.
2. **Repository name:** `study-hub`
3. Choose **Public**. Free GitHub Pages needs a public repo. Only the app's code is public. Your mistakes and scores live on your iPad, never on GitHub.
4. Leave everything else as it is and tap **Create repository**.

### 3. Put the app's files in it
**Easiest:** tell Claude (in the Claude Code session that built this) your GitHub username and repo name. It can connect to the repo and push all the files for you. Then skip to step 4.

**By hand (if you have the files on your iPad):**
1. On the new repo's page, tap **uploading an existing file**.
2. Tap **choose your files**, then pick the files from the Files app. Folders must keep their names (`css/`, `js/`, `js/views/`, `icons/`, `docs/`). If a folder won't upload, use **Add file → Create new file** and type the path, e.g. `js/views/log.js`, then paste the file's contents.
3. Tap **Commit changes**.

### 4. Turn on GitHub Pages
1. In the repo, tap **Settings** (if you can't see it, tap the **⋯** menu).
2. In the left list tap **Pages**.
3. Under **Build and deployment → Source** choose **Deploy from a branch**.
4. **Branch:** `main`, folder **/(root)** → **Save**.
5. Wait 1–2 minutes and refresh. The page shows **"Your site is live at https://YOUR-USERNAME.github.io/study-hub/"**.

### 5. Add it to your Home Screen
1. Open that link in **Safari** (not Chrome or another app).
2. Tap the **Share** button (square with an arrow) → **Add to Home Screen** → **Add**.
3. Open Study Hub from the Home Screen icon from now on. It runs full-screen like an app.

> ⚠️ Safari keeps Home Screen app data separate from Safari tab data. Pick one (the Home Screen app is best) and always use that. If you've been testing in a Safari tab, **Export** there and **Import** in the Home Screen app.

### 6. Updating later
When files change on GitHub, the live site updates within a couple of minutes. To make sure the app on your iPad picks up the change, close it fully (swipe it away in the app switcher) and open it again.

---

## Backups (important)
iPadOS can clear website data that hasn't been used for a long time, and deleting the Home Screen icon deletes its data too. So:
- **Export weekly** (Settings → Export backup → Save to Files → iCloud Drive). The app shows a banner after 7 days without an export.
- **To restore:** Settings → Import file… → pick the backup. Entries already present are skipped. Tick "restore settings" to bring back exam dates and topic lists.

## After changing any file
Run `python3 tools/set-version.py` before committing. It stamps every file reference with a new version, so Safari never mixes old and new files (that mix stops the app at "Loading…").

## Project layout
```
index.html              app shell (header, tabs, containers)
manifest.webmanifest    Home Screen app info
css/app.css             all styles (one shared palette: `THEME` in config.js)
js/config.js            subjects, topic lists, error types, colours ← edit to add subjects
js/db.js                IndexedDB wrapper
js/model.js             record shapes and dates
js/store.js             in-memory state + save/delete
js/importexport.js      JSON validation, merge-import, export
js/analysis.js          weak-spot ranking, error breakdown, score series
js/charts.js            touch-friendly SVG/HTML charts
js/claudePrompt.js      "Instructions for Claude" text (includes live topic lists)
js/ui.js                small DOM helpers (sheets, toasts, form fields)
js/photos.js            photo compression, on-device text reading, score finder
js/views/dashboard.js   the one-page subject view (puts all sections together)
js/views/*.js           one file per section (today, weak spots + log, chat, forms, settings)
vendor/tesseract/       bundled OCR engine + English model (Apache-2.0)
vendor/anthropic/       official Anthropic SDK, bundled for the browser (used only with an API key)
docs/import-schema.md   the JSON format for Claude
```

## Adding a subject later
In `js/config.js`:
1. Find the subject in `SUBJECTS` (Psychology, Maths AI, Geography, English, Spanish, TOK, EE are already listed) and change `enabled: false` to `enabled: true`.
2. Optionally add a topic list under `DEFAULT_TOPICS` with the same `id`. You can also type it in Settings later.

That's all. The tabs, forms, filters, import checks and Claude instructions pick it up automatically.

## Build status
- **Phase 1 (done):** data model, subject tabs, mistake log with search and filters, quick-add, test list, JSON import/export, Paste JSON, Claude instructions, editable topic lists, exam countdown, backup reminder.
- **Phase 2 (done):** retest quiz with 3 → 7 → 21-day spacing and undo, weak-spot heatmap and knowledge-vs-technique breakdown, score-trend and open-vs-mastered charts, practice queue (SAT Question Bank paths, IB references, custom questions with hidden mark schemes, YouTube links).
- **Redesign (done):** one page per subject instead of tabs, softer per-subject colours (sage/teal for Biology, peach/rose for SAT), add tests and question photos from the camera or photo library, with on-device score reading.
- **Simplified (done):** one calm sage palette for every subject, retests and the practice queue removed, weak spots and the mistake log merged, a daily Today list, and the Ask Claude chat.
- **Phase 3:** offline support (service worker), weekly report, polish to match the layout image.
