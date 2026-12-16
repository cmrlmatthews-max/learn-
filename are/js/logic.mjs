/*
  ARE Cube: pure logic. No DOM, no storage. Every function takes its inputs
  (including "today") so the Node tests can run it without a browser.

  Dates are local calendar days written "YYYY-MM-DD".
*/

/* ---------- Dates ---------- */

export function pad2(n) { return (n < 10 ? '0' : '') + n; }

export function todayStr(date) {
  const d = date || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

export function isDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function toUTC(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(s, n) {
  const t = new Date(toUTC(s) + n * 86400000);
  return t.getUTCFullYear() + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate());
}

export function daysBetween(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

/* ---------- Leitner ---------- */

export const BOXES = 5;
// Days until a card is due again, by box number 1 to 5.
export const INTERVAL_DAYS = [0, 1, 2, 4, 8, 16];

/* A progress record: { box, due, n (reviews), m (misses), last }. */
export function gradeCard(rec, correct, today) {
  const prev = rec && typeof rec === 'object' ? rec : { box: 0, n: 0, m: 0 };
  const from = prev.box >= 1 ? prev.box : 1;
  const box = correct ? Math.min(BOXES, from + 1) : 1;
  return {
    box,
    due: addDays(today, INTERVAL_DAYS[box]),
    n: (prev.n || 0) + 1,
    m: (prev.m || 0) + (correct ? 0 : 1),
    last: today
  };
}

export function isDue(rec, today) {
  return !rec || !rec.due || rec.due <= today;
}

function inTopic(card, topic) {
  return !topic || topic === 'all' || card.topic === topic;
}

/* Counts for the deck header. */
export function dueCounts(cards, progress, today, topic) {
  const pool = cards.filter((c) => inTopic(c, topic));
  let due = 0;
  let fresh = 0;
  let next = null;
  for (const c of pool) {
    const rec = progress[c.id];
    if (!rec) { fresh += 1; due += 1; continue; }
    if (isDue(rec, today)) due += 1;
    else if (next === null || rec.due < next) next = rec.due;
  }
  return { total: pool.length, due, fresh, next };
}

/*
  Build a session: an array of card ids.
  mode "due": cards due today, then new cards.
  mode "all": every card in scope, lowest box first.
  mode "weak": every card in scope, highest miss rate first.
*/
export function buildSession(cards, progress, opts) {
  const o = opts || {};
  const today = o.today;
  const limit = o.limit > 0 ? o.limit : 20;
  const mode = o.mode || 'due';
  const pool = cards.map((c, i) => ({ c, i })).filter((x) => inTopic(x.c, o.topic));
  const rate = (rec) => (rec && rec.n ? rec.m / rec.n : 0);
  let list;
  if (mode === 'due') {
    list = pool.filter((x) => isDue(progress[x.c.id], today));
    list.sort((a, b) => {
      const ra = progress[a.c.id];
      const rb = progress[b.c.id];
      if (!ra && !rb) return a.i - b.i;
      if (!ra) return 1;
      if (!rb) return -1;
      return ra.due < rb.due ? -1 : ra.due > rb.due ? 1 : ra.box - rb.box || a.i - b.i;
    });
  } else if (mode === 'weak') {
    list = pool.slice();
    list.sort((a, b) => {
      const d = rate(progress[b.c.id]) - rate(progress[a.c.id]);
      if (d) return d;
      const ba = (progress[a.c.id] || {}).box || 0;
      const bb = (progress[b.c.id] || {}).box || 0;
      return ba - bb || a.i - b.i;
    });
  } else {
    list = pool.slice();
    list.sort((a, b) => {
      const ba = (progress[a.c.id] || {}).box || 0;
      const bb = (progress[b.c.id] || {}).box || 0;
      return ba - bb || a.i - b.i;
    });
  }
  return list.slice(0, limit).map((x) => x.c.id);
}

/* ---------- Stats ---------- */

/*
  Per-topic review counts. Cards and quiz questions both count.
  progress is keyed by card id and quizProgress by question id. Both are global, so a review of a
  shared item counts on every division that holds it.
*/
export function topicStats(cards, progress, quiz, quizProgress) {
  const out = {};
  const slot = (id) => out[id] || (out[id] = { cards: 0, questions: 0, reviews: 0, misses: 0, mastered: 0 });
  for (const c of cards) {
    const t = slot(c.topic);
    t.cards += 1;
    const rec = progress[c.id];
    if (rec) {
      t.reviews += rec.n || 0;
      t.misses += rec.m || 0;
      if (rec.box === BOXES) t.mastered += 1;
    }
  }
  for (const q of quiz || []) {
    const t = slot(q.topic);
    t.questions += 1;
    const rec = (quizProgress || {})[q.id];
    if (rec) {
      t.reviews += rec.n || 0;
      t.misses += (rec.n || 0) - (rec.c || 0);
    }
  }
  return out;
}

/* Topics ranked by miss rate. A topic needs minReviews reviews to appear. */
export function weakTopics(topics, cards, progress, opts) {
  const o = opts || {};
  const min = o.minReviews || 3;
  const stats = topicStats(cards, progress, o.quiz, o.quizProgress);
  const names = {};
  for (const t of topics) names[t.id] = t.name;
  const rows = [];
  for (const id of Object.keys(stats)) {
    const s = stats[id];
    if (s.reviews < min) continue;
    rows.push({ id, name: names[id] || id, reviews: s.reviews, misses: s.misses, rate: s.misses / s.reviews, cards: s.cards, questions: s.questions });
  }
  rows.sort((a, b) => b.rate - a.rate || b.reviews - a.reviews || a.name.localeCompare(b.name));
  return rows;
}

export function divisionStats(cards, progress, days, today, quiz, quizProgress) {
  const boxes = [0, 0, 0, 0, 0];
  let seen = 0;
  let reviews = 0;
  let misses = 0;
  for (const c of cards) {
    const rec = progress[c.id];
    if (!rec || !rec.n) continue;
    seen += 1;
    reviews += rec.n;
    misses += rec.m || 0;
    if (rec.box >= 1 && rec.box <= BOXES) boxes[rec.box - 1] += 1;
  }
  let qSeen = 0;
  let qAnswered = 0;
  let qCorrect = 0;
  for (const q of quiz || []) {
    const rec = (quizProgress || {})[q.id];
    if (!rec || !rec.n) continue;
    qSeen += 1;
    qAnswered += rec.n;
    qCorrect += rec.c || 0;
  }
  return {
    total: cards.length,
    seen,
    unseen: cards.length - seen,
    mastered: boxes[BOXES - 1],
    reviews,
    accuracy: reviews ? Math.round(((reviews - misses) / reviews) * 100) : null,
    boxes,
    quizTotal: (quiz || []).length,
    quizSeen: qSeen,
    quizAnswered: qAnswered,
    quizCorrect: qCorrect,
    quizAccuracy: qAnswered ? Math.round((qCorrect / qAnswered) * 100) : null,
    streak: streak(days || [], today),
    lastStudy: days && days.length ? days.slice().sort()[days.length - 1] : null
  };
}

/* ---------- Practice questions ---------- */

/* A quiz record: { n (answered), c (correct), last }. */
export function gradeQuiz(rec, correct, today) {
  const prev = rec && typeof rec === 'object' ? rec : { n: 0, c: 0 };
  return { n: (prev.n || 0) + 1, c: (prev.c || 0) + (correct ? 1 : 0), last: today };
}

export function sanitizeQuizProgress(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const id of Object.keys(p)) {
    const r = p[id];
    if (!r || typeof r !== 'object') continue;
    const n = Number(r.n);
    const c = Number(r.c);
    if (!Number.isInteger(n) || n < 1 || !Number.isInteger(c) || c < 0 || c > n) continue;
    out[id] = { n, c, last: isDateStr(r.last) ? r.last : '' };
  }
  return out;
}

/* Question ids for a practice round: unseen first, then the highest miss rate, then the longest ago. */
export function buildQuizSession(quiz, quizProgress, opts) {
  const o = opts || {};
  const limit = o.limit > 0 ? o.limit : 10;
  const pool = quiz.map((q, i) => ({ q, i })).filter((x) => inTopic(x.q, o.topic));
  const rank = (x) => {
    const r = quizProgress[x.q.id];
    return r && r.n ? { seen: 1, miss: (r.n - r.c) / r.n, last: r.last || '' } : { seen: 0, miss: 0, last: '' };
  };
  pool.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra.seen - rb.seen || rb.miss - ra.miss || (ra.last < rb.last ? -1 : ra.last > rb.last ? 1 : 0) || a.i - b.i;
  });
  return pool.slice(0, limit).map((x) => x.q.id);
}

export function streak(days, today) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n += 1; d = addDays(d, -1); }
  return n;
}

export function addStudyDay(days, today) {
  if (days.includes(today)) return days;
  return days.concat(today).sort().slice(-400);
}

/* ---------- Exam ---------- */

export const STATUSES = [
  { id: 'none', label: 'Not started' },
  { id: 'studying', label: 'Studying' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'passed', label: 'Passed' }
];

export function statusLabel(id) {
  const s = STATUSES.find((x) => x.id === id);
  return s ? s.label : STATUSES[0].label;
}

export function sanitizeExam(e) {
  const o = e && typeof e === 'object' ? e : {};
  return {
    date: isDateStr(o.date) ? o.date : '',
    status: STATUSES.some((s) => s.id === o.status) ? o.status : '',
    passedDate: isDateStr(o.passedDate) ? o.passedDate : '',
    notes: typeof o.notes === 'string' ? o.notes.slice(0, 4000) : ''
  };
}

/* A status the learner set wins. Otherwise it follows the data. */
export function effectiveStatus(exam, hasReviews) {
  const e = sanitizeExam(exam);
  if (e.status) return e.status;
  if (e.date) return 'scheduled';
  return hasReviews ? 'studying' : 'none';
}

export function countdown(dateStr, today) {
  if (!isDateStr(dateStr)) return null;
  const days = daysBetween(today, dateStr);
  let text;
  if (days > 1) text = 'In ' + days + ' days';
  else if (days === 1) text = 'Tomorrow';
  else if (days === 0) text = 'Today';
  else if (days === -1) text = 'Yesterday';
  else text = Math.abs(days) + ' days ago';
  return { days, text };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(s) {
  if (!isDateStr(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  return MONTHS[m - 1] + ' ' + d + ', ' + y;
}

/* Short line for a cube face. Empty when there is nothing to say. */
export function faceLine(exam, status, today) {
  const e = sanitizeExam(exam);
  if (status === 'passed') return e.passedDate ? 'Passed ' + formatDate(e.passedDate) : '';
  if (!e.date) return '';
  const c = countdown(e.date, today);
  return c ? 'Exam ' + c.text.charAt(0).toLowerCase() + c.text.slice(1) : '';
}

/* ---------- Content: topics and cards ---------- */

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function slug(name) {
  const s = String(name).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'topic';
}

const FALLBACK_TOPIC = 'General';

function clean(v) { return typeof v === 'string' ? v.trim() : ''; }

function cleanShared(v) {
  if (!Array.isArray(v)) return null;
  const out = Array.from(new Set(v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().toLowerCase())));
  return out.length ? out : null;
}

/*
  Normalize raw topics, cards, and quiz questions from any source into the module shape.
  Topic references may be a topic id or a topic name. Unknown names become new topics.
  A card or question may carry "shared": ["pcm", "pjm"], the divisions that hold the same id.
  Returns { topics, cards, quiz, errors } where errors are { line, message }.
  "line" is the 1-based item number for JSON, or the file line for CSV.
*/
export function normalizeContent(rawTopics, rawCards, division, rawQuiz) {
  const errors = [];
  const topics = [];
  const byId = new Map();
  const byName = new Map();

  function addTopic(id, name) {
    const t = { id, name };
    topics.push(t);
    byId.set(id, t);
    byName.set(name.toLowerCase(), t);
    return t;
  }

  for (const t of Array.isArray(rawTopics) ? rawTopics : []) {
    const name = clean(t && t.name) || clean(t && t.id);
    const id = clean(t && t.id) || slug(name);
    if (!name || byId.has(id)) continue;
    addTopic(id, name);
  }

  function resolveTopic(ref) {
    const r = clean(ref) || FALLBACK_TOPIC;
    if (byId.has(r)) return byId.get(r).id;
    const named = byName.get(r.toLowerCase());
    if (named) return named.id;
    let id = slug(r);
    let n = 2;
    while (byId.has(id)) { id = slug(r) + '-' + n; n += 1; }
    return addTopic(id, r).id;
  }

  const seen = new Map();
  const cards = [];
  (Array.isArray(rawCards) ? rawCards : []).forEach((c, i) => {
    const line = c && c.line ? c.line : i + 1;
    const front = clean(c && c.front);
    const back = clean(c && c.back);
    if (!front) { errors.push({ line, message: 'The front is empty.' }); return; }
    if (!back) { errors.push({ line, message: 'The back is empty.' }); return; }
    const topic = resolveTopic(c.topic);
    const id = clean(c.id) || division + '-' + fnv1a(topic + '\n' + front);
    const card = { id, topic, front, back };
    const source = clean(c.source);
    if (source) card.source = source;
    const shared = cleanShared(c.shared);
    if (shared) card.shared = shared;
    if (seen.has(id)) { cards[seen.get(id)] = card; return; }
    seen.set(id, cards.length);
    cards.push(card);
  });

  const qseen = new Map();
  const quiz = [];
  (Array.isArray(rawQuiz) ? rawQuiz : []).forEach((x, i) => {
    const line = i + 1;
    const q = clean(x && x.q);
    const opts = x && Array.isArray(x.opts) ? x.opts.map(clean) : [];
    if (!q) { errors.push({ line, message: 'Question ' + line + ' has no text.' }); return; }
    if (opts.length < 2 || opts.some((o) => !o)) { errors.push({ line, message: 'Question ' + line + ' needs at least two answers.' }); return; }
    if (!Number.isInteger(x.correct) || x.correct < 0 || x.correct >= opts.length) { errors.push({ line, message: 'Question ' + line + ' has no valid correct answer.' }); return; }
    const topic = resolveTopic(x.topic);
    const id = clean(x.id) || division + '-q-' + fnv1a(topic + '\n' + q);
    const item = { id, topic, q, opts, correct: x.correct, exp: clean(x.exp) };
    const shared = cleanShared(x.shared);
    if (shared) item.shared = shared;
    if (qseen.has(id)) { quiz[qseen.get(id)] = item; return; }
    qseen.set(id, quiz.length);
    quiz.push(item);
  });
  return { topics, cards, quiz, errors };
}

/* Merge by id. Extra entries replace base entries in place. New ones go last. */
export function mergeById(base, extra) {
  const out = base.slice();
  const index = new Map(out.map((x, i) => [x.id, i]));
  for (const x of extra) {
    if (index.has(x.id)) out[index.get(x.id)] = x;
    else { index.set(x.id, out.length); out.push(x); }
  }
  return out;
}

export function mergeContent(base, extra) {
  const b = base || {};
  const e = extra || {};
  return {
    topics: mergeById(b.topics || [], e.topics || []),
    cards: mergeById(b.cards || [], e.cards || []),
    quiz: mergeById(b.quiz || [], e.quiz || [])
  };
}

/* Keep the record with more reviews. */
export function mergeProgress(a, b) {
  const out = Object.assign({}, a || {});
  for (const id of Object.keys(b || {})) {
    const x = out[id];
    const y = b[id];
    if (!x || (y.n || 0) > (x.n || 0) || ((y.n || 0) === (x.n || 0) && (y.last || '') > (x.last || ''))) out[id] = y;
  }
  return out;
}

export function mergeDays(a, b) {
  return Array.from(new Set((a || []).concat(b || []))).sort().slice(-400);
}

export function sanitizeProgress(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const id of Object.keys(p)) {
    const r = p[id];
    if (!r || typeof r !== 'object') continue;
    const box = Number(r.box);
    const n = Number(r.n);
    const m = Number(r.m);
    if (!Number.isInteger(box) || box < 1 || box > BOXES) continue;
    if (!Number.isInteger(n) || n < 0 || !Number.isInteger(m) || m < 0 || m > n) continue;
    out[id] = { box, due: isDateStr(r.due) ? r.due : '', n, m, last: isDateStr(r.last) ? r.last : '' };
  }
  return out;
}

/* ---------- CSV ---------- */

/* Parse CSV text into rows of { line, cells }. Handles quotes, doubled quotes, CRLF, and a BOM. */
export function parseCSV(text, delim) {
  let s = String(text);
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const d = delim || detectDelimiter(s);
  const rows = [];
  let cells = [];
  let cell = '';
  let inQ = false;
  let line = 1;
  let startLine = 1;
  let wasQuoted = false;

  function endCell() { cells.push(cell); cell = ''; wasQuoted = false; }
  function endRow() {
    endCell();
    if (cells.some((c) => c.trim() !== '') || wasQuoted) rows.push({ line: startLine, cells });
    cells = [];
    startLine = line;
  }

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cell += '"'; i += 1; } else inQ = false;
      } else {
        if (ch === '\n') line += 1;
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      inQ = true;
      wasQuoted = true;
    } else if (ch === d) {
      endCell();
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      line += 1;
      endRow();
      startLine = line;
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || cells.length) endRow();
  return rows;
}

export function detectDelimiter(s) {
  const first = String(s).split(/\r?\n/, 1)[0] || '';
  const tabs = (first.match(/\t/g) || []).length;
  const commas = (first.match(/,/g) || []).length;
  return tabs > commas ? '\t' : ',';
}

function isHeader(cells) {
  const a = (cells[0] || '').trim().toLowerCase();
  const b = (cells[1] || '').trim().toLowerCase();
  const c = (cells[2] || '').trim().toLowerCase();
  return a === 'topic' && (b === 'front' || b === 'question') && (c === 'back' || c === 'answer');
}

/* CSV columns: topic, front, back, and an optional source. A header row is allowed. */
export function csvToContent(text, division) {
  const rows = parseCSV(text);
  const raw = [];
  const errors = [];
  rows.forEach((row, i) => {
    if (i === 0 && isHeader(row.cells)) return;
    if (row.cells.length < 3) {
      errors.push({ line: row.line, message: 'This row needs three columns: topic, front, back.' });
      return;
    }
    raw.push({ line: row.line, topic: row.cells[0], front: row.cells[1], back: row.cells[2], source: row.cells[3] });
  });
  const out = normalizeContent([], raw, division);
  return { topics: out.topics, cards: out.cards, quiz: [], errors: errors.concat(out.errors).sort((a, b) => a.line - b.line), extras: null };
}

/* ---------- Import ---------- */

/*
  Read pasted or picked text. JSON starts with { or [. Anything else is CSV.
  Returns { ok, kind, topics, cards, errors, extras, message }.
  extras holds progress, exam, and days when the file came from Export.
*/
export function parseImport(text, division) {
  const t = String(text == null ? '' : text).replace(/^﻿/, '').trim();
  if (!t) return { ok: false, kind: null, topics: [], cards: [], errors: [], extras: null, message: 'There is nothing to import.' };
  if (t[0] === '{' || t[0] === '[') {
    let obj;
    try { obj = JSON.parse(t); } catch (e) {
      return { ok: false, kind: 'json', topics: [], cards: [], errors: [], extras: null, message: 'The JSON could not be read. Check for a missing comma or quote.' };
    }
    return jsonToContent(obj, division);
  }
  const r = csvToContent(t, division);
  return finish('csv', r, division);
}

function finish(kind, r, division) {
  const quiz = r.quiz || [];
  if (!r.cards.length && !quiz.length) {
    return { ok: false, kind, topics: [], cards: [], quiz: [], errors: r.errors, extras: r.extras, message: 'No cards were found.' };
  }
  return { ok: true, kind, topics: r.topics, cards: r.cards, quiz, errors: r.errors, extras: r.extras, message: '' };
}

export function jsonToContent(obj, division) {
  const isArr = Array.isArray(obj);
  if (!isArr && (!obj || typeof obj !== 'object')) {
    return { ok: false, kind: 'json', topics: [], cards: [], errors: [], extras: null, message: 'The JSON needs a "cards" list.' };
  }
  if (!isArr && obj.division && String(obj.division).toLowerCase() !== division) {
    return { ok: false, kind: 'json', topics: [], cards: [], errors: [], extras: null, message: 'This file is for "' + obj.division + '". Open that division to import it.' };
  }
  const rawCards = isArr ? obj : (obj.cards === undefined && Array.isArray(obj.quiz) ? [] : obj.cards);
  if (!Array.isArray(rawCards)) {
    return { ok: false, kind: 'json', topics: [], cards: [], errors: [], extras: null, message: 'The JSON needs a "cards" list.' };
  }
  const out = normalizeContent(isArr ? [] : obj.topics, rawCards, division, isArr ? [] : obj.quiz);
  let extras = null;
  if (!isArr && (obj.progress || obj.quizProgress || obj.exam || obj.days || obj.counts)) {
    extras = {
      progress: sanitizeProgress(obj.progress),
      quizProgress: sanitizeQuizProgress(obj.quizProgress),
      exam: obj.exam ? sanitizeExam(obj.exam) : null,
      days: Array.isArray(obj.days) ? obj.days.filter(isDateStr) : [],
      counts: sanitizeCounts(obj.counts)
    };
  }
  return finish('json', { topics: out.topics, cards: out.cards, quiz: out.quiz, errors: out.errors, extras }, division);
}

/* ---------- Export ---------- */

export function buildExport(info) {
  return {
    version: 1,
    division: info.division,
    name: info.name,
    exportedAt: info.exportedAt,
    placeholder: info.cards.length === 0 && !(info.quiz || []).length,
    topics: info.topics,
    cards: info.cards,
    quiz: info.quiz || [],
    progress: info.progress,
    quizProgress: info.quizProgress || {},
    exam: info.exam,
    days: info.days,
    counts: info.counts || {}
  };
}


/* ---------- Daily review counts ---------- */

/*
  counts: { "YYYY-MM-DD": number of reviews that day } for one division.
  Older saves only have the study-days list (days.<division>). migrateCounts() gives those days a
  count of 1, so the heatmap shows them as light days and nothing saved before is lost.
*/
export const COUNT_KEEP_DAYS = 400;

export function sanitizeCounts(c) {
  const out = {};
  if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
  for (const d of Object.keys(c)) {
    const n = Number(c[d]);
    if (isDateStr(d) && Number.isInteger(n) && n > 0) out[d] = n;
  }
  return trimCounts(out);
}

function trimCounts(c) {
  const keys = Object.keys(c).sort();
  if (keys.length <= COUNT_KEEP_DAYS) return c;
  const out = {};
  for (const k of keys.slice(-COUNT_KEEP_DAYS)) out[k] = c[k];
  return out;
}

/* Fill in days that have no count with 1. A day that has a count keeps it. */
export function migrateCounts(counts, days) {
  const out = sanitizeCounts(counts);
  for (const d of days || []) if (isDateStr(d) && !out[d]) out[d] = 1;
  return trimCounts(out);
}

/* Add n reviews to a day. Returns a new object. */
export function bumpCount(counts, day, n) {
  const out = Object.assign({}, counts || {});
  out[day] = (out[day] || 0) + (n === undefined ? 1 : n);
  return trimCounts(out);
}

/* Keep the larger count for each day. */
export function mergeCounts(a, b) {
  const out = Object.assign({}, sanitizeCounts(a));
  const y = sanitizeCounts(b);
  for (const d of Object.keys(y)) out[d] = Math.max(out[d] || 0, y[d]);
  return trimCounts(out);
}

/* Add several divisions together (for the all-divisions heatmap). */
export function sumCounts(list) {
  const out = {};
  for (const c of list) for (const d of Object.keys(c || {})) out[d] = (out[d] || 0) + (c[d] || 0);
  return out;
}

/* 0 = Sunday. */
export function weekday(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/*
  Level 0 to 4 for a count. 0 is no reviews. The rest split 1..max into four even steps,
  so the busiest day is always level 4 and any single review is at least level 1.
*/
export function heatLevel(n, max) {
  if (!n || n <= 0 || !max || max <= 0) return 0;
  return Math.max(1, Math.min(4, Math.ceil((n / max) * 4)));
}

/*
  Heatmap grid: `weeks` columns (oldest first), 7 rows each (Sunday first). The last column holds today.
  Days after today are marked future. Each cell: { date, n, level, future }.
  Also returns max, total, and month labels ({ col, label } where a month begins in that column).
*/
export function heatmapGrid(counts, today, weeks) {
  const w = weeks || 26;
  const c = counts || {};
  const lastSunday = addDays(today, -weekday(today));
  const first = addDays(lastSunday, -7 * (w - 1));
  const cols = [];
  let max = 0;
  let total = 0;
  for (let i = 0; i < w; i++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const date = addDays(first, i * 7 + r);
      const future = date > today;
      const n = future ? 0 : (c[date] || 0);
      if (n > max) max = n;
      total += n;
      col.push({ date, n, level: 0, future });
    }
    cols.push(col);
  }
  for (const col of cols) for (const cell of col) cell.level = heatLevel(cell.n, max);
  const months = [];
  let prev = '';
  cols.forEach((col, i) => {
    const m = col[0].date.slice(0, 7);
    if (m !== prev) { months.push({ col: i, month: Number(m.slice(5)) }); prev = m; }
  });
  return { weeks: cols, max, total, months };
}

/*
  Mastery per topic. cardShare is the share of the topic's cards in box 4 or 5.
  quizAccuracy is correct answers over answers for the topic's questions (null with no answers).
  Topics with no cards and no questions are left out.
*/
export function topicMastery(topics, cards, progress, quiz, quizProgress) {
  const rows = [];
  const byId = {};
  const slot = (id) => byId[id] || (byId[id] = { cards: 0, strong: 0, seen: 0, questions: 0, answered: 0, correct: 0 });
  for (const c of cards) {
    const t = slot(c.topic);
    t.cards += 1;
    const rec = (progress || {})[c.id];
    if (rec && rec.n) t.seen += 1;
    if (rec && rec.box >= 4) t.strong += 1;
  }
  for (const q of quiz || []) {
    const t = slot(q.topic);
    t.questions += 1;
    const rec = (quizProgress || {})[q.id];
    if (rec && rec.n) { t.answered += rec.n; t.correct += rec.c || 0; }
  }
  const names = {};
  for (const t of topics) names[t.id] = t.name;
  for (const id of Object.keys(byId)) {
    const t = byId[id];
    rows.push({
      id,
      name: names[id] || id,
      cards: t.cards,
      strong: t.strong,
      seen: t.seen,
      questions: t.questions,
      answered: t.answered,
      cardShare: t.cards ? t.strong / t.cards : null,
      quizAccuracy: t.answered ? t.correct / t.answered : null
    });
  }
  const order = {};
  topics.forEach((t, i) => { order[t.id] = i; });
  rows.sort((a, b) => (order[a.id] === undefined ? 1e9 : order[a.id]) - (order[b.id] === undefined ? 1e9 : order[b.id]) || a.name.localeCompare(b.name));
  return rows;
}

/*
  Level for the cube face, 0 to 100: how far up the five boxes the division's cards have climbed.
  A card in box b counts b/5 (a card never seen counts 0), so the level rises with every review and
  reaches 100 only when every card is mastered.
*/
export function levelPct(cards, progress) {
  if (!cards.length) return 0;
  let sum = 0;
  for (const c of cards) {
    const rec = (progress || {})[c.id];
    if (rec && rec.box >= 1 && rec.box <= BOXES) sum += rec.box / BOXES;
  }
  return Math.round((sum / cards.length) * 100);
}
