/**
 * photos.js — photos of papers, score reports and questions.
 *
 *  - compressPhoto(): shrinks a camera/library photo to a JPEG (≤1800px) so
 *    hundreds of photos still fit comfortably on the iPad.
 *  - photoURL(): a cached object URL for showing a stored photo.
 *  - readText(): on-device OCR with Tesseract.js (vendored in /vendor, so it
 *    works offline and the photo never leaves the iPad).
 *  - findScores(): pulls likely scores/grades out of the OCR text.
 */

const MAX_SIDE = 1800;

/** Turn a File from <input type=file> into a compressed JPEG Blob. */
export async function compressPhoto(file) {
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.78));
  return { blob: blob || file, width: w, height: h };
}

function loadImage(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo format could not be opened. Try a screenshot or JPEG.')); };
    img.src = url;
  });
}

/* ---------- Showing photos ---------- */
const urlCache = new Map();
export function photoURL(photo) {
  if (!urlCache.has(photo.id)) urlCache.set(photo.id, URL.createObjectURL(photo.blob));
  return urlCache.get(photo.id);
}
export function forgetPhotoURL(id) {
  const u = urlCache.get(id);
  if (u) { URL.revokeObjectURL(u); urlCache.delete(id); }
}

/* ---------- Blob <-> data URL (for backups) ---------- */
export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
export async function dataURLToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

/* ---------- OCR ---------- */
let workerPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load the text reader.'));
    document.head.appendChild(s);
  });
}

/** Read the text in a photo. onProgress(0..1, label) reports loading/reading. */
export async function readText(blob, onProgress = () => {}) {
  const base = new URL('vendor/tesseract/', location.href).href;
  if (!workerPromise) {
    workerPromise = (async () => {
      onProgress(0.05, 'Loading text reader…');
      await loadScript(base + 'tesseract.min.js');
      return window.Tesseract.createWorker('eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base + 'lang',
        logger: m => {
          if (m.status === 'recognizing text') onProgress(0.3 + 0.7 * m.progress, 'Reading photo…');
          else if (m.progress != null) onProgress(0.05 + 0.25 * m.progress, 'Loading text reader…');
        },
      });
    })().catch(e => { workerPromise = null; throw e; });
  }
  const worker = await workerPromise;
  onProgress(0.3, 'Reading photo…');
  const { data } = await worker.recognize(blob);
  onProgress(1, 'Done');
  return data.text || '';
}

/**
 * Suggest values from OCR text. Returns [{ label, fields }] where `fields`
 * is what tapping the suggestion fills into the test form.
 *   IB:  "28/40", "28 out of 40", "Grade 5", "70%"
 *   SAT: total 400–1600, Math and Reading & Writing 200–800
 */
export function findScores(text, kind) {
  const t = text.replace(/[|]/g, '/').replace(/\s+/g, ' ');
  const out = [];
  const add = (label, fields) => { if (!out.some(o => o.label === label)) out.push({ label, fields }); };

  if (kind === 'sat') {
    const nums = [...t.matchAll(/\b(\d{3,4})\b/g)].map(m => Number(m[1]));
    const math = t.match(/math[^0-9]{0,30}(\d{3})\b/i);
    const rw = t.match(/(?:reading\s*(?:and|&)\s*writing|r\s*&\s*w|evidence[- ]based)[^0-9]{0,30}(\d{3})\b/i);
    const ok = (n, lo, hi) => n >= lo && n <= hi && n % 10 === 0;
    const m = math && ok(+math[1], 200, 800) ? +math[1] : null;
    const r = rw && ok(+rw[1], 200, 800) ? +rw[1] : null;
    // A total is a 400–1600 number; best if it equals Math + R&W.
    let total = m && r && nums.includes(m + r) ? m + r : null;
    if (!total) total = nums.find(n => ok(n, 400, 1600) && n !== m && n !== r && n >= 800) || (m && r ? m + r : null);
    if (total) add(`Total ${total}`, { score: total, maxScore: 1600 });
    if (m) add(`Math ${m}`, { math: m });
    if (r) add(`R&W ${r}`, { rw: r });
    return out;
  }

  // IB / school papers
  for (const mm of t.matchAll(/\b(\d{1,3}(?:\.5)?)\s*(?:\/|out of|of)\s*(\d{1,3})\b/gi)) {
    const a = Number(mm[1]), b = Number(mm[2]);
    if (b >= 5 && b <= 300 && a <= b) add(`${a}/${b}`, { score: a, maxScore: b });
  }
  const g = t.match(/\bgrade\s*[:=]?\s*([1-7])\b/i) || t.match(/\blevel\s*[:=]?\s*([1-7])\b/i);
  if (g) add(`Grade ${g[1]}`, { grade: g[1] });
  for (const pm of t.matchAll(/\b(\d{1,3}(?:\.\d)?)\s*%/g)) {
    const p = Number(pm[1]); if (p <= 100) add(`${p}%`, { percent: p });
  }
  // Put "biggest denominator" fractions first: usually the paper total.
  out.sort((x, y) => (y.fields.maxScore || 0) - (x.fields.maxScore || 0));
  return out.slice(0, 8);
}
