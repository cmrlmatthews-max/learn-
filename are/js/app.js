/*
  ARE Cube: app. Builds the cube, the division panel, and the five tabs.
  Pure logic lives in logic.mjs and cube-math.mjs. This file talks to the DOM and to storage.
  Text from cards and questions is always set with textContent, never innerHTML.
*/
import * as L from './logic.mjs';
import { createCube } from './cube.js';
import { drawingEl } from './drawings.js';
import { stampEl, heatmapEl, masteryEl } from './viz.js';

const UI = window.SharedUI || null;

const DIVISIONS = [
  { id: 'pcm', abbr: 'PcM', name: 'Practice Management' },
  { id: 'pjm', abbr: 'PjM', name: 'Project Management' },
  { id: 'pa', abbr: 'PA', name: 'Programming & Analysis' },
  { id: 'ppd', abbr: 'PPD', name: 'Project Planning & Design' },
  { id: 'pdd', abbr: 'PDD', name: 'Project Development & Documentation' },
  { id: 'ce', abbr: 'CE', name: 'Construction & Evaluation' }
];
const BY_ID = Object.fromEntries(DIVISIONS.map((d, i) => [d.id, Object.assign({ index: i }, d)]));
const TABS = [
  { id: 'cards', label: 'Cards' },
  { id: 'practice', label: 'Practice' },
  { id: 'progress', label: 'Progress' },
  { id: 'weak', label: 'Weak topics' },
  { id: 'exam', label: 'Exam' }
];
const SESSION_CARDS = 20;
const SESSION_QUESTIONS = 10;

/* ---------- Small helpers ---------- */

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k of Object.keys(props || {})) {
    const v = props[k];
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  append(e, kids);
  return e;
}
function append(e, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(e, k);
    else e.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
  }
}
function svgEl(tag, attrs) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k of Object.keys(attrs || {})) e.setAttribute(k, attrs[k]);
  return e;
}
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
function pad2(n) { return n < 10 ? '0' + n : String(n); }

/* ---------- Storage ---------- */

const fallbackMem = {};
const store = UI ? UI.store('are.') : {
  get(k, f) { try { const v = localStorage.getItem('are.' + k); return v === null ? f : JSON.parse(v); } catch (e) { return k in fallbackMem ? fallbackMem[k] : f; } },
  set(k, v) { try { localStorage.setItem('are.' + k, JSON.stringify(v)); return true; } catch (e) { fallbackMem[k] = v; return false; } },
  remove(k) { try { localStorage.removeItem('are.' + k); } catch (e) { delete fallbackMem[k]; } }
};

let saveWarned = false;
function save(key, value) {
  const ok = store.set(key, value);
  if (!ok && !saveWarned) {
    saveWarned = true;
    showBanner('This browser cannot save your progress. It will be lost when you close the page.');
  }
  return ok;
}

function showBanner(msg) { const b = $('banner'); b.textContent = msg; b.hidden = false; }

/* ---------- State ---------- */

const state = {
  data: {},          // by division id
  progress: {},      // card id -> Leitner record, global across divisions
  qprog: {},         // question id -> { n, c, last }, global
  div: null,
  tab: 'cards',
  topic: 'all',
  cs: null,          // flashcard session
  ps: null,          // practice session
  importOpen: false,
  importText: '',
  preview: null,
  confirm: null,     // 'remove' | 'reset' | null
  examSaved: ''
};

let cube = null;
let sheet = null;
let toastTimer = 0;

function today() { return L.todayStr(); }
function rec(id) { return state.data[id || state.div]; }
function topicName(div, id) {
  const t = rec(div).merged.topics.find((x) => x.id === id);
  return t ? t.name : id;
}
function sharedText(item) {
  if (!item.shared || item.shared.length < 2) return '';
  const list = item.shared.map((id) => BY_ID[id]).filter(Boolean).sort((a, b) => a.index - b.index).map((d) => d.abbr);
  return list.length > 1 ? 'Shared: ' + list.join(' · ') : '';
}

/* ---------- Loading ---------- */

async function loadDivision(d) {
  const blank = { topics: [], cards: [], quiz: [] };
  let file = Object.assign({ placeholder: true, loadError: false }, blank);
  try {
    const res = await fetch('data/' + d.id + '.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('status ' + res.status);
    const j = await res.json();
    const n = L.normalizeContent(j.topics, j.cards, d.id, j.quiz);
    file = { placeholder: !!j.placeholder && !n.cards.length && !n.quiz.length, loadError: false, topics: n.topics, cards: n.cards, quiz: n.quiz };
  } catch (e) {
    file.loadError = true;
  }
  const imp = store.get('cards.' + d.id, null);
  const n2 = imp ? L.normalizeContent(imp.topics, imp.cards, d.id, imp.quiz) : blank;
  const days = Array.isArray(store.get('days.' + d.id, [])) ? store.get('days.' + d.id, []).filter(L.isDateStr) : [];
  const r = {
    id: d.id,
    file,
    imported: { topics: n2.topics, cards: n2.cards, quiz: n2.quiz },
    days,
    // Daily review counts. Saves from before this existed only have days, so those days count as 1.
    counts: L.migrateCounts(store.get('counts.' + d.id, {}), days),
    exam: L.sanitizeExam(store.get('exam.' + d.id, {}))
  };
  remerge(r);
  return r;
}

function remerge(r) { r.merged = L.mergeContent(r.file, r.imported); }

/* ---------- Derived numbers ---------- */

function stats(id) {
  const r = rec(id);
  return L.divisionStats(r.merged.cards, state.progress, r.days, today(), r.merged.quiz, state.qprog);
}
function statusOf(id) {
  const s = stats(id);
  return L.effectiveStatus(rec(id).exam, s.reviews > 0 || s.quizAnswered > 0);
}

/* ---------- Cube faces ---------- */

const faceEls = [];

function buildFaces() {
  const cubeEl = $('cube');
  DIVISIONS.forEach((d, i) => {
    const face = h('article', { class: 'face', 'data-face': i, 'data-div': d.id },
      h('div', { class: 'sheet' },
        h('div', { class: 'level', 'aria-hidden': 'true', style: '--lvl:0' }, h('span', { class: 'level-tag' }, h('i', { text: '\u25BD' }), ' ', h('span', { class: 'lvl-n', text: '0%' }))),
        h('div', { class: 'face-top' },
          h('span', { class: 'face-index', 'aria-hidden': 'true', text: 'A-' + pad2(i + 1) }),
          h('span', { class: 'chip', 'data-status': 'none' })),
        h('div', { class: 'face-head', 'aria-hidden': 'true' },
          h('span', { class: 'face-abbr', text: d.abbr }),
          h('span', { class: 'face-cap' }, 'ARE 5.0 \u00B7 ', h('b', { text: 'SHEET ' + (i + 1) + '/6' }))),
        h('div', { class: 'dwg-wrap', 'aria-hidden': 'true' }, drawingEl(d.id)),
        h('div', { class: 'stamp-slot', 'aria-hidden': 'true' })),
      h('div', { class: 'titleblock' },
        h('div', { class: 'tb-name' },
          h('p', { class: 'face-name', text: d.name }),
          h('p', { class: 'face-line' })),
        h('div', { class: 'tb-mark', 'aria-hidden': 'true' }, h('b', { text: 'CMRLM' }), h('span', { text: 'A-' + pad2(i + 1) }))),
      h('button', { type: 'button', class: 'face-open', 'aria-label': 'Open ' + d.name, text: 'Open ' + d.name,
        onclick: (e) => { if (e.detail === 0) openDivision(d.id, 'cards', { write: true }); } }));
    faceEls.push(face);
    cubeEl.appendChild(face);
    void face.offsetWidth; // commit the empty level so the first fill animates
  });
}

const shownStatus = {};   // division id -> the status last drawn, to animate the stamp on a change to Passed

function syncStamps(id, status, animate) {
  const d = BY_ID[id];
  const slot = faceEls[d.index].querySelector('.stamp-slot');
  const passed = status === 'passed';
  const date = rec(id).exam.passedDate;
  const had = shownStatus[id] === 'passed';
  const key = passed ? date : '';
  const fresh = passed && animate && !had;
  const pslot = $('panel-stamp');
  const forPanel = state.div === id && pslot;
  if (!passed) {
    slot.textContent = '';
    slot.removeAttribute('data-key');
    if (forPanel) pslot.textContent = '';
  } else {
    if (slot.getAttribute('data-key') !== key || fresh) {
      slot.textContent = '';
      const st = stampEl(d.abbr, date);
      if (fresh) st.classList.add('is-new');
      slot.appendChild(st);
      slot.setAttribute('data-key', key);
    }
    if (forPanel) {
      if (pslot.getAttribute('data-key') !== id + key || fresh) {
        pslot.textContent = '';
        const st = stampEl(d.abbr, date);
        if (fresh) st.classList.add('is-new');
        pslot.appendChild(st);
        pslot.setAttribute('data-key', id + key);
      }
    }
  }
  if (!passed && forPanel) pslot.removeAttribute('data-key');
  shownStatus[id] = status;
}

let firstFacePaint = true;

function updateFace(id) {
  const d = BY_ID[id];
  const el = faceEls[d.index];
  const s = stats(id);
  const status = statusOf(id);
  const pct = L.levelPct(rec(id).merged.cards, state.progress);
  el.querySelector('.level').style.setProperty('--lvl', String(pct));
  el.querySelector('.lvl-n').textContent = pct + '%';
  const chip = el.querySelector('.chip');
  chip.textContent = L.statusLabel(status);
  chip.setAttribute('data-status', status);
  const line = L.faceLine(rec(id).exam, status, today()) || (s.total ? s.mastered + ' of ' + s.total + ' mastered' : 'No cards yet');
  el.querySelector('.face-line').textContent = line;
  syncStamps(id, status, !firstFacePaint);
  el.setAttribute('aria-label', d.name + '. ' + L.statusLabel(status) + '. ' +
    (s.total ? pct + ' percent progress, ' + s.mastered + ' of ' + s.total + ' cards mastered.' : 'No cards yet.') + (line ? ' ' + line + '.' : ''));
  if (state.div === id) renderPanelHead();
  renderLogbook();
}

function updateAllFaces() { DIVISIONS.forEach((d) => updateFace(d.id)); firstFacePaint = false; }

function setFaceA11y(facing) {
  faceEls.forEach((el, i) => {
    el.setAttribute('aria-hidden', i === facing ? 'false' : 'true');
    el.querySelector('.face-open').tabIndex = i === facing ? 0 : -1;
  });
  const d = DIVISIONS[facing];
  $('face-label').textContent = (facing + 1) + ' of 6: ' + d.name;
  $('open-front').textContent = 'Open ' + d.abbr;
  document.querySelectorAll('#picker .ui-chip').forEach((b, i) => b.setAttribute('aria-pressed', i === facing ? 'true' : 'false'));
  store.set('face', facing);
}

function buildControls() {
  document.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => cube.go(b.getAttribute('data-turn'))));
  const picker = $('picker');
  DIVISIONS.forEach((d, i) => {
    picker.appendChild(h('button', { type: 'button', class: 'ui-chip', 'aria-pressed': 'false', 'aria-label': d.name, text: d.abbr, onclick: () => cube.goTo(i) }));
  });
  $('open-front').addEventListener('click', () => openDivision(DIVISIONS[cube.face()].id, 'cards', { write: true }));
}

/* ---------- Study log (all divisions) ---------- */

function renderLogbook() {
  const box = $('heat-all');
  if (!box) return;
  const all = L.sumCounts(DIVISIONS.map((d) => (state.data[d.id] ? state.data[d.id].counts : {})));
  const key = JSON.stringify([today(), all]);
  if (box.getAttribute('data-key') === key) return;
  box.setAttribute('data-key', key);
  box.textContent = '';
  box.appendChild(heatmapEl(all, today(), { weeks: 26, label: 'Study calendar, all divisions' }));
}

/* ---------- Toast ---------- */

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.setAttribute('data-open', 'true');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.setAttribute('data-open', 'false'), 3000);
}

/* ---------- Panel and routing ---------- */

function urlFor(div, tab) { return location.origin + location.pathname + '#' + div + '/' + tab; }

function writeResume() {
  if (!UI || !state.div) return;
  const t = TABS.find((x) => x.id === state.tab);
  try { UI.resume.set({ label: BY_ID[state.div].name + ', ' + t.label, url: urlFor(state.div, state.tab) }); } catch (e) { /* ignore */ }
}

function writeHash(replace) {
  if (!UI || !state.div) return;
  UI.hash.write(state.div + '/' + state.tab, state.topic !== 'all' ? { topic: state.topic } : {}, { replace: !!replace });
}

function openDivision(id, tab, o) {
  const opts = o || {};
  if (!BY_ID[id]) return;
  const t = TABS.some((x) => x.id === tab) ? tab : 'cards';
  const same = state.div === id;
  if (!same) { state.cs = null; state.ps = null; state.preview = null; state.confirm = null; state.importOpen = false; state.importText = ''; state.examSaved = ''; }
  state.div = id;
  state.tab = t;
  state.topic = opts.topic || (same ? state.topic : 'all');
  const d = BY_ID[id];
  renderPanelHead();
  document.body.setAttribute('data-panel', 'open');
  renderTabs();
  renderTab();
  if (!sheet.isOpen()) { sheet.open('large'); }
  if (cube.face() !== d.index) cube.goTo(d.index);
  if (opts.write) writeHash(false);
  writeResume();
}

function renderPanelHead() {
  const d = BY_ID[state.div];
  if (!d) return;
  $('panel').setAttribute('data-div', d.id);
  $('panel-eyebrow').textContent = 'Division ' + (d.index + 1) + ' of 6 · ' + d.abbr;
  $('panel-title').textContent = d.name;
  const status = statusOf(d.id);
  const ps = $('panel-stamp');
  if (status !== 'passed') { ps.textContent = ''; ps.removeAttribute('data-key'); }
  else syncStamps(d.id, status, false);
}

function closePanel() { if (sheet.isOpen()) sheet.close(); else onPanelClosed(); }

function onPanelClosed() {
  document.body.removeAttribute('data-panel');
  state.div = null;
  if (UI && UI.hash.read().path) UI.hash.write('', {}, { replace: true });
}

function setTab(tab, o) {
  state.tab = tab;
  renderTabs();
  renderTab();
  writeHash(true);
  writeResume();
  if (o && o.focus) UI && UI.focusTo($('tabpanel'));
}

function applyRoute() {
  if (!UI) return;
  const r = UI.hash.read();
  const parts = r.path.split('/');
  if (!parts[0]) { if (sheet.isOpen()) sheet.close(); return; }
  if (!BY_ID[parts[0]]) return;
  const tab = TABS.some((x) => x.id === parts[1]) ? parts[1] : 'cards';
  const topic = r.params.topic || 'all';
  if (sheet.isOpen() && state.div === parts[0] && state.tab === tab && state.topic === topic) return;
  if (state.div === parts[0] && sheet.isOpen()) {
    state.tab = tab; state.topic = topic; renderTabs(); renderTab(); writeResume();
    return;
  }
  openDivision(parts[0], tab, { topic });
}

function renderTabs() {
  const box = $('tabs');
  box.textContent = '';
  TABS.forEach((t) => {
    const sel = t.id === state.tab;
    box.appendChild(h('button', {
      type: 'button', class: 'tab', role: 'tab', id: 'tab-' + t.id, 'aria-selected': sel ? 'true' : 'false',
      'aria-controls': 'tabpanel', tabindex: sel ? '0' : '-1', text: t.label,
      onclick: () => setTab(t.id),
      onkeydown: (e) => {
        const i = TABS.findIndex((x) => x.id === state.tab);
        let n = -1;
        if (e.key === 'ArrowRight') n = (i + 1) % TABS.length;
        else if (e.key === 'ArrowLeft') n = (i + TABS.length - 1) % TABS.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = TABS.length - 1;
        if (n < 0) return;
        e.preventDefault();
        e.stopPropagation();
        setTab(TABS[n].id);
        $('tab-' + TABS[n].id).focus();
      }
    }));
  });
  const cur = $('tab-' + state.tab);
  if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* ignore */ } }
  $('tabpanel').setAttribute('aria-labelledby', 'tab-' + state.tab);
}

function renderTab() {
  const box = $('tabpanel');
  box.textContent = '';
  const fn = { cards: renderCards, practice: renderPractice, progress: renderProgress, weak: renderWeak, exam: renderExam }[state.tab];
  fn(box);
}

/* ---------- Shared pieces ---------- */

function topicSelect(items, onChange) {
  const r = rec();
  const counts = {};
  items.forEach((x) => { counts[x.topic] = (counts[x.topic] || 0) + 1; });
  const topics = r.merged.topics.filter((t) => counts[t.id]);
  if (state.topic !== 'all' && !counts[state.topic]) state.topic = 'all';
  if (!topics.length) return null;
  const sel = h('select', { class: 'select', id: 'topic-sel' },
    h('option', { value: 'all', text: 'All topics (' + items.length + ')' }),
    topics.map((t) => h('option', { value: t.id, text: t.name + ' (' + counts[t.id] + ')' })));
  sel.value = state.topic;
  sel.addEventListener('change', () => { state.topic = sel.value; writeHash(true); onChange(); });
  return h('div', { class: 'field' }, h('label', { for: 'topic-sel', text: 'Topic' }), sel);
}

function emptyState(what) {
  const r = rec();
  return h('div', { class: 'empty' },
    h('h3', { text: 'No ' + what + ' yet' }),
    h('p', { class: 'muted', text: 'Add ' + what + ' for ' + BY_ID[state.div].name + ' by importing a JSON or CSV file.' }),
    h('button', { type: 'button', class: 'ui-btn ui-btn--primary', text: 'Import ' + (what === 'cards' ? 'cards' : 'questions'),
      onclick: () => { state.importOpen = true; setTab('cards'); const d = $('import-details'); if (d) { d.open = true; d.scrollIntoView({ block: 'nearest' }); UI && UI.focusTo($('import-file')); } } }));
}

function dayBump() {
  const r = rec();
  const t = today();
  const next = L.addStudyDay(r.days, t);
  if (next !== r.days) { r.days = next; save('days.' + state.div, next); }
  r.counts = L.bumpCount(r.counts, t);
  save('counts.' + state.div, r.counts);
}

/* ---------- Flashcards ---------- */

function renderCards(box) {
  const r = rec();
  const cards = r.merged.cards;
  if (state.cs && state.cs.done) { renderSummary(box); return; }
  if (state.cs) { renderCardSession(box); return; }

  if (!cards.length) {
    box.appendChild(emptyState('cards'));
  } else {
    const sel = topicSelect(cards, renderTab);
    if (sel) box.appendChild(sel);
    const c = L.dueCounts(cards, state.progress, today(), state.topic);
    box.appendChild(h('p', { class: 'deck-count', text: plural(c.due, 'card') + ' due · ' + c.fresh + ' new · ' + c.total + ' in all' }));
    if (c.due > 0) {
      const n = Math.min(c.due, SESSION_CARDS);
      box.appendChild(h('button', { type: 'button', class: 'ui-btn ui-btn--primary', 'data-sheet-focus': '', text: 'Study ' + plural(n, 'card'), onclick: () => startCards('due') }));
    } else {
      box.appendChild(h('p', { text: 'You are all caught up.' + (c.next ? ' The next card is due ' + L.formatDate(c.next) + '.' : '') }));
      box.appendChild(h('button', { type: 'button', class: 'ui-btn', text: 'Study anyway', onclick: () => startCards('all') }));
    }
  }
  box.appendChild(importExport());
}

function startCards(mode, topic) {
  const r = rec();
  if (topic) state.topic = topic;
  const ids = L.buildSession(r.merged.cards, state.progress, { today: today(), topic: state.topic, mode, limit: SESSION_CARDS });
  if (!ids.length) { toast('No cards to study.'); return; }
  state.cs = { ids, queue: ids.map((id) => ({ id, retry: false })), pos: 0, flipped: false, firstTry: {}, done: false };
  writeHash(true);
  renderTab();
  focusCard();
}

function focusCard() { const b = document.getElementById('fc'); if (b && UI) UI.focusTo(b); }

function renderCardSession(box) {
  const s = state.cs;
  const r = rec();
  const item = s.queue[s.pos];
  const card = r.merged.cards.find((c) => c.id === item.id);
  const sharedLine = sharedText(card);
  const side = s.flipped ? 'back' : 'front';
  const pct = Math.round((s.pos / s.queue.length) * 100);

  box.appendChild(h('div', { class: 'session-bar' },
    h('span', { text: 'Card ' + (s.pos + 1) + ' of ' + s.queue.length + (item.retry ? ' · second look' : '') }),
    h('div', { class: 'ui-progress', role: 'progressbar', 'aria-label': 'Session progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) },
      h('span', { class: 'ui-progress__fill', style: 'width:' + pct + '%' })),
    h('button', { type: 'button', class: 'ui-btn ui-btn--quiet', text: 'End', onclick: () => { s.done = true; renderTab(); } })));

  const textEl = h('div', { class: 'fc-text', 'aria-live': 'polite', text: s.flipped ? card.back : card.front });
  const foot = h('div', { class: 'fc-foot' });
  if (s.flipped && card.source) foot.appendChild(h('p', { text: 'Source: ' + card.source }));
  foot.appendChild(h('p', { text: s.flipped ? '' : 'Tap to see the answer.' }));
  const cardBtn = h('button', {
    type: 'button', class: 'fc' + (s.justFlipped ? ' flip' : ''), id: 'fc', 'data-side': side,
    'aria-label': (s.flipped ? 'Answer. ' : 'Question. ') + (s.flipped ? card.back : card.front) + (s.flipped ? '' : ' Activate to see the answer.'),
    onclick: () => { if (!s.flipped) { s.flipped = true; s.justFlipped = true; renderTab(); focusCard(); } }
  },
    h('div', { class: 'fc-meta' }, h('span', { text: (s.flipped ? 'Answer' : 'Question') + ' · ' + topicName(state.div, card.topic) }), sharedLine ? h('span', { class: 'tag', text: sharedLine }) : null),
    textEl, foot);
  s.justFlipped = false;
  box.appendChild(cardBtn);

  if (s.flipped) {
    box.appendChild(h('div', { class: 'grade' },
      h('button', { type: 'button', class: 'ui-btn', 'aria-keyshortcuts': 'ArrowLeft', text: 'Missed', onclick: () => gradeCurrent(false) }),
      h('button', { type: 'button', class: 'ui-btn ui-btn--primary', 'aria-keyshortcuts': 'ArrowRight', text: 'Got it', onclick: () => gradeCurrent(true) })));
    box.appendChild(h('p', { class: 'keys', text: 'Keys: left arrow for Missed, right arrow for Got it.' }));
  } else {
    box.appendChild(h('p', { class: 'keys', text: 'Keys: Space or Enter turns the card over.' }));
  }
}

function gradeCurrent(correct) {
  const s = state.cs;
  if (!s || s.done || !s.flipped) return;
  const item = s.queue[s.pos];
  if (!item.retry) {
    state.progress[item.id] = L.gradeCard(state.progress[item.id], correct, today());
    s.firstTry[item.id] = correct;
    save('progress', state.progress);
    dayBump();
    if (!correct) s.queue.push({ id: item.id, retry: true });
  }
  s.pos += 1;
  s.flipped = false;
  if (s.pos >= s.queue.length) s.done = true;
  updateFace(state.div);
  renderTab();
  if (!s.done) focusCard();
}

function renderSummary(box) {
  const s = state.cs;
  const r = rec();
  const ids = Object.keys(s.firstTry);
  const got = ids.filter((id) => s.firstTry[id]).length;
  const missed = ids.filter((id) => !s.firstTry[id]);
  const acc = ids.length ? Math.round((got / ids.length) * 100) : null;
  box.appendChild(h('h3', { id: 'summary-h', tabindex: '-1', text: ids.length ? 'Session done' : 'Session ended' }));
  box.appendChild(h('div', { class: 'summary-grid' },
    tile(ids.length, 'Reviewed'), tile(acc === null ? '—' : acc + '%', 'Right first time'),
    tile(got, 'Got it'), tile(missed.length, 'Missed')));
  const c = L.dueCounts(r.merged.cards, state.progress, today(), state.topic);
  if (c.due > 0) box.appendChild(h('p', { class: 'muted', text: plural(c.due, 'card') + ' still due.' }));
  const row = h('div', { class: 'row' });
  if (missed.length) {
    row.appendChild(h('button', { type: 'button', class: 'ui-btn ui-btn--primary', text: 'Study missed (' + missed.length + ')', onclick: () => {
      state.cs = { ids: missed, queue: missed.map((id) => ({ id, retry: false })), pos: 0, flipped: false, firstTry: {}, done: false };
      renderTab(); focusCard();
    } }));
  }
  if (c.due > 0) row.appendChild(h('button', { type: 'button', class: 'ui-btn', text: 'Study more', onclick: () => { state.cs = null; startCards('due'); } }));
  row.appendChild(h('button', { type: 'button', class: 'ui-btn', text: 'Back to deck', onclick: () => { state.cs = null; renderTab(); } }));
  box.appendChild(row);
  if (UI) UI.focusTo($('summary-h'));
}

function tile(n, label) {
  return h('div', { class: 'tile' }, h('span', { class: 'tile-n', text: String(n) }), h('span', { class: 'tile-l', text: label }));
}

/* ---------- Practice (multiple choice) ---------- */

function renderPractice(box) {
  const r = rec();
  const quiz = r.merged.quiz;
  if (state.ps && state.ps.done) { renderPracticeSummary(box); return; }
  if (state.ps) { renderQuestion(box); return; }
  if (!quiz.length) {
    box.appendChild(h('div', { class: 'empty' },
      h('h3', { text: 'No questions yet' }),
      h('p', { class: 'muted', text: 'Practice questions for ' + BY_ID[state.div].name + ' are not here yet. A JSON import can add them.' })));
    box.appendChild(importExport());
    return;
  }
  const sel = topicSelect(quiz, renderTab);
  if (sel) box.appendChild(sel);
  const pool = quiz.filter((q) => state.topic === 'all' || q.topic === state.topic);
  const seen = pool.filter((q) => state.qprog[q.id] && state.qprog[q.id].n).length;
  box.appendChild(h('p', { class: 'deck-count', text: plural(pool.length, 'question') + ' · ' + seen + ' answered before' }));
  box.appendChild(h('button', { type: 'button', class: 'ui-btn ui-btn--primary', 'data-sheet-focus': '', text: 'Practice ' + plural(Math.min(pool.length, SESSION_QUESTIONS), 'question'), onclick: startPractice }));
}

function startPractice() {
  const r = rec();
  const ids = L.buildQuizSession(r.merged.quiz, state.qprog, { topic: state.topic, limit: SESSION_QUESTIONS });
  if (!ids.length) { toast('No questions to practice.'); return; }
  state.ps = { ids, pos: 0, picked: null, results: [], done: false };
  writeHash(true);
  renderTab();
  UI && UI.focusTo($('tabpanel'));
}

function renderQuestion(box) {
  const s = state.ps;
  const r = rec();
  const q = r.merged.quiz.find((x) => x.id === s.ids[s.pos]);
  const answered = s.picked !== null;
  const pct = Math.round((s.pos / s.ids.length) * 100);
  const sharedLine = sharedText(q);
  box.appendChild(h('div', { class: 'session-bar' },
    h('span', { text: 'Question ' + (s.pos + 1) + ' of ' + s.ids.length }),
    h('div', { class: 'ui-progress', role: 'progressbar', 'aria-label': 'Round progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) },
      h('span', { class: 'ui-progress__fill', style: 'width:' + pct + '%' })),
    h('button', { type: 'button', class: 'ui-btn ui-btn--quiet', text: 'End', onclick: () => { s.done = true; renderTab(); } })));
  box.appendChild(h('div', { class: 'fc-meta' }, h('span', { text: topicName(state.div, q.topic) }), sharedLine ? h('span', { class: 'tag', text: sharedLine }) : null));
  box.appendChild(h('p', { class: 'q-text', id: 'q-text', tabindex: '-1', text: q.q }));
  const list = h('ul', { class: 'opts', 'aria-labelledby': 'q-text' });
  q.opts.forEach((text, i) => {
    let st = '';
    if (answered) st = i === q.correct ? 'right' : i === s.picked ? 'wrong' : '';
    const key = String.fromCharCode(65 + i);
    list.appendChild(h('li', {}, h('button', {
      type: 'button', class: 'opt', 'data-state': st || false, disabled: answered, 'aria-keyshortcuts': String(i + 1),
      'aria-label': key + '. ' + text + (st === 'right' ? '. Correct answer.' : st === 'wrong' ? '. Your answer. Not correct.' : ''),
      onclick: () => pickAnswer(i)
    }, h('span', { class: 'opt-key', 'aria-hidden': 'true', text: key }), h('span', { class: 'opt-text', text }))));
  });
  box.appendChild(list);
  if (answered) {
    const ok = s.picked === q.correct;
    box.appendChild(h('p', { class: 'verdict', 'data-ok': ok ? 'true' : 'false', role: 'status', text: ok ? 'Right.' : 'Not quite. The answer is ' + String.fromCharCode(65 + q.correct) + '.' }));
    if (q.exp) box.appendChild(h('p', { class: 'exp', text: q.exp }));
    const last = s.pos + 1 >= s.ids.length;
    box.appendChild(h('button', { type: 'button', class: 'ui-btn ui-btn--primary', id: 'next-q', text: last ? 'See results' : 'Next question', onclick: nextQuestion }));
  } else {
    box.appendChild(h('p', { class: 'keys', text: 'Keys: 1 to 4 pick an answer.' }));
  }
}

function pickAnswer(i) {
  const s = state.ps;
  if (!s || s.done || s.picked !== null) return;
  const r = rec();
  const q = r.merged.quiz.find((x) => x.id === s.ids[s.pos]);
  if (i < 0 || i >= q.opts.length) return;
  s.picked = i;
  const ok = i === q.correct;
  s.results.push(ok);
  state.qprog[q.id] = L.gradeQuiz(state.qprog[q.id], ok, today());
  save('quiz', state.qprog);
  dayBump();
  renderTab();
  const nx = $('next-q');
  if (nx && UI) UI.focusTo(nx);
}

function nextQuestion() {
  const s = state.ps;
  s.pos += 1;
  s.picked = null;
  if (s.pos >= s.ids.length) s.done = true;
  renderTab();
  if (!s.done && UI) UI.focusTo($('q-text'));
}

function renderPracticeSummary(box) {
  const s = state.ps;
  const right = s.results.filter(Boolean).length;
  box.appendChild(h('h3', { id: 'summary-h', tabindex: '-1', text: s.results.length ? 'Round done' : 'Round ended' }));
  box.appendChild(h('div', { class: 'summary-grid' },
    tile(right + ' of ' + s.results.length, 'Right'),
    tile(s.results.length ? Math.round((right / s.results.length) * 100) + '%' : '—', 'Accuracy')));
  box.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'ui-btn ui-btn--primary', text: 'Practice again', onclick: () => { state.ps = null; startPractice(); } }),
    h('button', { type: 'button', class: 'ui-btn', text: 'Done', onclick: () => { state.ps = null; renderTab(); } })));
  if (UI) UI.focusTo($('summary-h'));
}

/* ---------- Progress ---------- */

function renderProgress(box) {
  const s = stats(state.div);
  if (!s.total && !s.quizTotal) {
    box.appendChild(h('div', { class: 'empty' }, h('h3', { text: 'No cards yet' }), h('p', { class: 'muted', text: 'Progress shows here after you add cards and study them.' })));
  }
  box.appendChild(h('div', { class: 'tiles' },
    tile(s.total, 'Cards'),
    tile(s.seen, 'Cards seen'),
    tile(s.mastered, 'Mastered (box 5)'),
    tile(s.accuracy === null ? '—' : s.accuracy + '%', 'Card accuracy'),
    tile(plural(s.streak, 'day'), 'Streak'),
    tile(s.lastStudy ? L.formatDate(s.lastStudy) : 'Never', 'Last studied')));
  if (s.total) {
    const max = Math.max(1, s.unseen, ...s.boxes);
    const names = ['Box 1', 'Box 2', 'Box 3', 'Box 4', 'Box 5'];
    box.appendChild(h('h3', { text: 'Cards by box' }));
    const bars = h('div', { class: 'bars' });
    const row = (label, n) => h('div', { class: 'bar-row' }, h('span', { text: label }),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + Math.round((n / max) * 100) + '%' })), h('span', { class: 'n', text: String(n) }));
    bars.appendChild(row('Not seen', s.unseen));
    s.boxes.forEach((n, i) => bars.appendChild(row(names[i], n)));
    box.appendChild(bars);
  }
  if (s.quizTotal) {
    box.appendChild(h('h3', { text: 'Practice questions' }));
    box.appendChild(h('div', { class: 'tiles' },
      tile(s.quizTotal, 'Questions'),
      tile(s.quizSeen, 'Questions seen'),
      tile(s.quizAccuracy === null ? '—' : s.quizAccuracy + '%', 'Practice accuracy')));
  }
  const r = rec();
  box.appendChild(h('div', { class: 'heat-section' },
    h('h3', { text: 'Study calendar' }),
    heatmapEl(r.counts, today(), { weeks: 26, div: state.div, label: 'Study calendar, ' + BY_ID[state.div].name })));
  const rows = L.topicMastery(r.merged.topics, r.merged.cards, state.progress, r.merged.quiz, state.qprog);
  if (rows.length) {
    box.appendChild(h('div', { class: 'heat-section' },
      h('h3', { text: 'Mastery by topic' }),
      h('p', { class: 'muted small', text: 'Cards: share in box 4 or 5. Quiz: right answers over answers.' }),
      masteryEl(rows)));
  }
}

/* ---------- Weak topics ---------- */

function renderWeak(box) {
  const r = rec();
  const rows = L.weakTopics(r.merged.topics, r.merged.cards, state.progress, { minReviews: 3, quiz: r.merged.quiz, quizProgress: state.qprog });
  box.appendChild(h('p', { class: 'muted small', text: 'Topics rank by how often you miss them. A topic needs 3 reviews or answers to appear.' }));
  if (!rows.length) {
    box.appendChild(h('div', { class: 'empty' }, h('h3', { text: 'Nothing to rank yet' }), h('p', { class: 'muted', text: 'Study a topic a few times. It shows here once you have 3 reviews.' })));
    return;
  }
  const list = h('ul', { class: 'weak-list' });
  rows.forEach((w) => {
    const pct = Math.round(w.rate * 100);
    list.appendChild(h('li', {}, h('button', { type: 'button', class: 'weak-item', onclick: () => studyTopic(w) },
      h('span', { class: 'name' }, h('span', { text: w.name }), h('span', { class: 'rate', text: pct + '% missed' })),
      h('span', { class: 'detail', text: plural(w.misses, 'miss', 'misses') + ' in ' + plural(w.reviews, 'review') + ' · ' + plural(w.cards, 'card') + ', ' + plural(w.questions, 'question') + '. Tap to study.' }),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + pct + '%' })))));
  });
  box.appendChild(list);
}

function studyTopic(w) {
  state.cs = null;
  state.ps = null;
  state.topic = w.id;
  if (w.cards > 0) {
    state.tab = 'cards';
    renderTabs();
    startCards('weak', w.id);
  } else {
    state.tab = 'practice';
    renderTabs();
    startPractice();
  }
  writeHash(true);
  writeResume();
}

/* ---------- Exam ---------- */

function renderExam(box) {
  const r = rec();
  const e = r.exam;
  const s = stats(state.div);
  const status = L.effectiveStatus(e, s.reviews > 0 || s.quizAnswered > 0);
  const cd = L.countdown(e.date, today());

  const big = h('div', { class: 'count-big', id: 'exam-count' });
  if (status === 'passed') {
    big.append(h('span', { class: 'n', text: 'Passed' }), h('span', { class: 'l', text: e.passedDate ? L.formatDate(e.passedDate) : 'Well done.' }));
  } else if (cd) {
    const n = cd.days > 1 ? String(cd.days) : cd.days < -1 ? String(-cd.days) : cd.text;
    const l = cd.days > 1 ? 'days to go' : cd.days < -1 ? 'days since the exam date' : L.formatDate(e.date);
    big.append(h('span', { class: 'n', text: n }), h('span', { class: 'l', text: l + (cd.days > 1 ? ' · ' + L.formatDate(e.date) : '') }));
  } else {
    big.append(h('span', { class: 'n', text: '—' }), h('span', { class: 'l', text: 'No exam date yet.' }));
  }
  box.appendChild(big);

  const msg = h('p', { class: 'status-line', role: 'status', 'aria-live': 'polite', text: state.examSaved });
  const flash = (t) => { state.examSaved = t; msg.textContent = t; };

  function commit(patch, rerender) {
    r.exam = L.sanitizeExam(Object.assign({}, r.exam, patch));
    if (!save('exam.' + state.div, r.exam)) { flash('Could not save.'); return; }
    updateFace(state.div);
    flash('Saved.');
    if (rerender) { renderTab(); }
  }

  const date = h('input', { type: 'date', class: 'input', id: 'exam-date', value: e.date });
  date.addEventListener('change', () => { const had = r.exam.date; commit({ date: date.value }, true); if (had !== r.exam.date) UI && UI.focusTo($('exam-date')); });

  const sel = h('select', { class: 'select', id: 'exam-status' }, L.STATUSES.map((x) => h('option', { value: x.id, text: x.label })));
  sel.value = status;
  sel.addEventListener('change', () => {
    const patch = { status: sel.value };
    if (sel.value === 'passed' && !r.exam.passedDate) patch.passedDate = today();
    commit(patch, true);
    UI && UI.focusTo($('exam-status'));
  });

  box.appendChild(h('div', { class: 'field' }, h('label', { for: 'exam-date', text: 'Exam date' }), date));
  box.appendChild(h('div', { class: 'field' }, h('label', { for: 'exam-status', text: 'Status' }), sel,
    e.status ? h('button', { type: 'button', class: 'ui-btn ui-btn--quiet', text: 'Use automatic status', onclick: () => { commit({ status: '' }, true); } })
             : h('p', { class: 'muted small', text: 'Status follows your date and study until you pick one.' })));
  if (status === 'passed') {
    const pd = h('input', { type: 'date', class: 'input', id: 'exam-passed', value: e.passedDate });
    pd.addEventListener('change', () => commit({ passedDate: pd.value }, true));
    box.appendChild(h('div', { class: 'field' }, h('label', { for: 'exam-passed', text: 'Passed on' }), pd));
  }
  const notes = h('textarea', { class: 'textarea', id: 'exam-notes', rows: '4', text: e.notes });
  let t = 0;
  notes.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => commit({ notes: notes.value }, false), 500); });
  notes.addEventListener('blur', () => { clearTimeout(t); if (notes.value !== r.exam.notes) commit({ notes: notes.value }, false); });
  box.appendChild(h('div', { class: 'field' }, h('label', { for: 'exam-notes', text: 'Notes' }), notes));
  box.appendChild(msg);
}

/* ---------- Import and export ---------- */

function importExport() {
  const r = rec();
  const status = h('p', { class: 'status-line', role: 'status', 'aria-live': 'polite', tabindex: '-1', id: 'io-status' });
  const say = (m, err) => { status.textContent = m; status.classList.toggle('is-error', !!err); };

  const file = h('input', { type: 'file', id: 'import-file', class: 'input', accept: '.json,.csv,.tsv,.txt,application/json,text/csv,text/plain' });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    try { state.importText = await f.text(); } catch (e) { say('That file could not be read.', true); return; }
    text.value = state.importText;
    previewImport(say);
    file.value = '';
  });
  const text = h('textarea', { class: 'textarea', id: 'import-text', rows: '5', spellcheck: 'false', autocapitalize: 'off', placeholder: 'topic,front,back' });
  text.value = state.importText;
  text.addEventListener('input', () => { state.importText = text.value; });

  const previewBox = h('div', { id: 'preview-box' });
  if (state.preview) previewBox.appendChild(previewView(say));

  const hasImported = r.imported.cards.length || r.imported.quiz.length;
  const hasProgress = r.merged.cards.some((c) => state.progress[c.id]) || r.merged.quiz.some((q) => state.qprog[q.id]);

  const inner = h('div', { class: 'inner' },
    h('p', { class: 'small muted', text: 'Add cards from a JSON or CSV file. Cards with the same id replace the ones already here.' }),
    h('div', { class: 'field' }, h('label', { for: 'import-file', text: 'Choose a file' }), file),
    h('div', { class: 'field' }, h('label', { for: 'import-text', text: 'Or paste JSON or CSV' }), text),
    h('button', { type: 'button', class: 'ui-btn', text: 'Preview import', onclick: () => previewImport(say) }),
    previewBox,
    h('details', { class: 'small' }, h('summary', { text: 'File format' }),
      h('p', { class: 'muted', text: 'CSV has three columns: topic, front, back. A fourth column holds a source. A header row is fine.' }),
      h('p', { class: 'code', text: 'topic,front,back,source\nFinance,"What is utilization?","Direct time over total time",My notes' }),
      h('p', { class: 'muted', text: 'JSON has topics, cards, and an optional quiz list. Each question has id, topic, q, opts, correct (the index), and exp.' }),
      h('p', { class: 'code', text: '{ "division": "' + state.div + '", "topics": [{ "id": "fin", "name": "Finance" }],\n  "cards": [{ "id": "c1", "topic": "fin", "front": "...", "back": "...", "source": "..." }],\n  "quiz": [{ "id": "q1", "topic": "fin", "q": "...", "opts": ["a","b","c","d"], "correct": 1, "exp": "..." }] }' })),
    h('hr'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'ui-btn', text: 'Export cards and progress', onclick: () => exportDivision(say) }),
      hasImported ? h('button', { type: 'button', class: 'ui-btn ui-btn--quiet', text: 'Remove imported cards', onclick: () => { state.confirm = 'remove'; renderTab(); } }) : null,
      hasProgress ? h('button', { type: 'button', class: 'ui-btn ui-btn--quiet', text: 'Reset progress', onclick: () => { state.confirm = 'reset'; renderTab(); } }) : null),
    state.confirm ? confirmView(say) : null,
    status);

  const det = h('details', { class: 'box', id: 'import-details' }, h('summary', { text: 'Import and export' }), inner);
  if (state.importOpen) det.open = true;
  det.addEventListener('toggle', () => { state.importOpen = det.open; });
  return det;
}

function previewImport(say) {
  const res = L.parseImport(state.importText, state.div);
  if (!res.ok) {
    state.preview = null;
    const pv = $('preview-box');
    if (pv) pv.textContent = '';
    say(res.message + (res.errors.length ? ' ' + res.errors[0].message : ''), true);
    return;
  }
  state.preview = res;
  say('');
  const pv = $('preview-box');
  if (pv) { pv.textContent = ''; pv.appendChild(previewView(say)); }
}

function previewView(say) {
  const p = state.preview;
  const r = rec();
  const have = new Set(r.merged.cards.map((c) => c.id).concat(r.merged.quiz.map((q) => q.id)));
  const items = p.cards.concat(p.quiz);
  const replaced = items.filter((x) => have.has(x.id)).length;
  const parts = [];
  if (p.cards.length) parts.push(plural(p.cards.length, 'card'));
  if (p.quiz.length) parts.push(plural(p.quiz.length, 'question'));
  const topics = new Set(items.map((x) => x.topic)).size;
  const box = h('div', { class: 'preview' },
    h('p', { text: 'Found ' + parts.join(' and ') + ' in ' + plural(topics, 'topic') + '.' + (replaced ? ' ' + replaced + ' will replace existing ones.' : '') }));
  if (p.extras) box.appendChild(h('p', { class: 'small muted', text: 'This file also holds progress. It comes back with the cards.' }));
  if (p.errors.length) {
    const ul = h('ul', {});
    p.errors.slice(0, 5).forEach((e) => ul.appendChild(h('li', { text: (p.kind === 'csv' ? 'Line ' : 'Item ') + e.line + ': ' + e.message })));
    if (p.errors.length > 5) ul.appendChild(h('li', { text: 'and ' + (p.errors.length - 5) + ' more.' }));
    box.appendChild(h('p', { class: 'small', text: plural(p.errors.length, 'item') + ' skipped:' }));
    box.appendChild(ul);
  }
  box.appendChild(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'ui-btn ui-btn--primary', text: 'Add ' + parts.join(' and '), onclick: () => applyImport(say) }),
    h('button', { type: 'button', class: 'ui-btn', text: 'Cancel', onclick: () => { state.preview = null; state.importText = ''; renderTab(); } })));
  return box;
}

function applyImport(say) {
  const p = state.preview;
  const r = rec();
  if (!p) return;
  const next = L.mergeContent(r.imported, { topics: p.topics, cards: p.cards, quiz: p.quiz });
  if (!save('cards.' + state.div, next)) { say('The cards could not be saved. Storage may be full or blocked.', true); return; }
  r.imported = next;
  remerge(r);
  if (p.extras) {
    state.progress = L.mergeProgress(state.progress, p.extras.progress);
    state.qprog = L.mergeProgress(state.qprog, p.extras.quizProgress);
    save('progress', state.progress);
    save('quiz', state.qprog);
    r.days = L.mergeDays(r.days, p.extras.days);
    save('days.' + state.div, r.days);
    r.counts = L.mergeCounts(r.counts, L.migrateCounts(p.extras.counts, p.extras.days));
    save('counts.' + state.div, r.counts);
    const e = r.exam;
    if (p.extras.exam && !e.date && !e.status && !e.passedDate && !e.notes) { r.exam = p.extras.exam; save('exam.' + state.div, r.exam); }
  }
  const n = p.cards.length + p.quiz.length;
  state.preview = null;
  state.importText = '';
  state.importOpen = false;
  updateFace(state.div);
  renderTab();
  toast('Added ' + plural(n, 'item') + '.');
}

function confirmView(say) {
  const what = state.confirm;
  const msg = what === 'remove'
    ? 'Remove every card and question you imported into this division? The built-in ones stay. Progress stays too.'
    : 'Reset all progress for the cards and questions in this division? Shared items reset on every division that has them.';
  return h('div', { class: 'preview', role: 'group', 'aria-label': 'Confirm' },
    h('p', { text: msg }),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'ui-btn ui-btn--danger', text: what === 'remove' ? 'Remove imported cards' : 'Reset progress', onclick: () => {
        const r = rec();
        if (what === 'remove') {
          r.imported = { topics: [], cards: [], quiz: [] };
          store.remove('cards.' + state.div);
          remerge(r);
        } else {
          r.merged.cards.forEach((c) => { delete state.progress[c.id]; });
          r.merged.quiz.forEach((q) => { delete state.qprog[q.id]; });
          save('progress', state.progress);
          save('quiz', state.qprog);
        }
        state.confirm = null;
        state.cs = null;
        state.ps = null;
        updateFace(state.div);
        renderTab();
        toast(what === 'remove' ? 'Imported cards removed.' : 'Progress reset.');
      } }),
      h('button', { type: 'button', class: 'ui-btn', text: 'Cancel', onclick: () => { state.confirm = null; renderTab(); } })));
}

function exportDivision(say) {
  const r = rec();
  const ids = new Set(r.merged.cards.map((c) => c.id));
  const qids = new Set(r.merged.quiz.map((q) => q.id));
  const pick = (obj, set) => Object.fromEntries(Object.entries(obj).filter(([k]) => set.has(k)));
  const out = L.buildExport({
    division: state.div, name: BY_ID[state.div].name, exportedAt: new Date().toISOString(),
    topics: r.merged.topics, cards: r.merged.cards, quiz: r.merged.quiz,
    progress: pick(state.progress, ids), quizProgress: pick(state.qprog, qids), exam: r.exam, days: r.days, counts: r.counts
  });
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'are-' + state.div + '-' + today() + '.json';
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say('Exported ' + plural(out.cards.length, 'card') + ' and ' + plural(out.quiz.length, 'question') + '.');
}

/* ---------- Keyboard ---------- */

function onKey(e) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  const typing = t && t.matches && t.matches('input, textarea, select');
  if (typing) return;
  if (sheet.isOpen()) {
    if (state.tab === 'cards' && state.cs && !state.cs.done && state.cs.flipped) {
      if (e.key === 'ArrowRight') { e.preventDefault(); gradeCurrent(true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); gradeCurrent(false); }
    } else if (state.tab === 'practice' && state.ps && !state.ps.done) {
      if (state.ps.picked === null && /^[1-4]$/.test(e.key)) { e.preventDefault(); pickAnswer(Number(e.key) - 1); }
      else if (state.ps.picked !== null && (e.key === 'ArrowRight' || e.key === 'n')) { e.preventDefault(); nextQuestion(); }
    }
    return;
  }
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir) { e.preventDefault(); cube.go(dir); return; }
  if (e.key === 'Enter' && t && t.id === 'stage') { e.preventDefault(); openDivision(DIVISIONS[cube.face()].id, 'cards', { write: true }); }
}

/* ---------- Start ---------- */

async function start() {
  if (!UI) showBanner('The shared files did not load. Progress still saves, but the links back to Learn are missing.');
  else {
    UI.init({ module: 'are', title: 'ARE Cube' });
    $('hub-slot').appendChild(UI.hubLink());
  }
  const reduced = () => (UI ? UI.motion.reduced() : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));

  buildFaces();
  cube = createCube({
    stage: $('stage'), cube: $('cube'), faces: faceEls, reduced,
    onSettle: (f) => setFaceA11y(f),
    onTap: (f) => openDivision(DIVISIONS[f].id, 'cards', { write: true })
  });
  buildControls();
  if (UI) sheet = UI.sheet($('panel'), { detents: ['peek', 'medium', 'large'], initial: 'large', onClose: onPanelClosed });
  else sheet = { open() {}, close() {}, isOpen: () => false };
  $('panel-close').addEventListener('click', closePanel);

  state.progress = L.sanitizeProgress(store.get('progress', {}));
  state.qprog = L.sanitizeQuizProgress(store.get('quiz', {}));
  const loaded = await Promise.all(DIVISIONS.map(loadDivision));
  loaded.forEach((r) => { state.data[r.id] = r; });
  if (loaded.some((r) => r.file.loadError)) showBanner('Some card files did not load. Open this page from the Learn site, not from a file.');
  updateAllFaces();

  const r0 = UI ? UI.hash.read() : { path: '' };
  const first = BY_ID[(r0.path || '').split('/')[0]];
  let startFace = first ? first.index : Number(store.get('face', 0));
  if (!(startFace >= 0 && startFace < 6)) startFace = 0;
  cube.intro(startFace);
  setFaceA11y(startFace);

  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', applyRoute);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { updateAllFaces(); if (state.div && state.tab === 'exam') renderTab(); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) updateAllFaces(); });
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.indexOf('are.') !== 0) return;
    state.progress = L.sanitizeProgress(store.get('progress', {}));
    state.qprog = L.sanitizeQuizProgress(store.get('quiz', {}));
    updateAllFaces();
  });
  applyRoute();
  document.documentElement.setAttribute('data-ready', 'true');
}

start();
