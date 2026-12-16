/*
  ARE Cube: small SVG pieces. The PASSED stamp, the study calendar heatmap, and the mastery bars.
  Everything is built with createElementNS and textContent. Counts and names are set as text.
  Pure binning and math live in logic.mjs.
*/
import * as L from './logic.mjs';

const NS = 'http://www.w3.org/2000/svg';

function se(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs || {})) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
}

/* ---------- Stamp ---------- */

/*
  A rubber stamp. The ink texture comes from the #ink filter defined once in index.html.
  abbr and date are shown on it, with the CMRLM mark.
*/
export function stampEl(abbr, passedDate) {
  const svg = se('svg', { viewBox: '0 0 160 100', class: 'stamp', 'aria-hidden': 'true', focusable: 'false' });
  const g = se('g', { class: 'stamp-ink', filter: 'url(#ink)' });
  g.append(
    se('rect', { x: 4, y: 4, width: 152, height: 92, rx: 7, class: 'st-ln st-heavy' }),
    se('rect', { x: 9.5, y: 9.5, width: 141, height: 81, rx: 4, class: 'st-ln' }),
    se('text', { x: 80, y: 49, 'text-anchor': 'middle', class: 'st-big' }, 'PASSED'),
    se('path', { d: 'M15 56H145', class: 'st-ln' }),
    se('text', { x: 16, y: 76, class: 'st-abbr' }, abbr),
    se('text', { x: 144, y: 69, 'text-anchor': 'end', class: 'st-date' }, passedDate ? L.formatDate(passedDate).toUpperCase() : 'ARE 5.0'),
    se('text', { x: 144, y: 83, 'text-anchor': 'end', class: 'st-mark' }, 'CMRLM'),
    se('text', { x: 16, y: 85, class: 'st-sub' }, 'ARE 5.0 DIVISION')
  );
  svg.appendChild(g);
  return svg;
}

/* ---------- Heatmap ---------- */

const CELL = 9;
const GAP = 2;
const LEFT = 11;
const TOP = 11;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function reviewsText(n) { return n + (n === 1 ? ' review' : ' reviews'); }

/*
  Study calendar: one square per day, `weeks` columns, Sunday at the top. Darker means more reviews.
  Returns a wrapper with the svg, a one-line readout (tap a day to read it), and the legend.
*/
export function heatmapEl(counts, today, o) {
  const opts = o || {};
  const grid = L.heatmapGrid(counts, today, opts.weeks || 26);
  const w = LEFT + grid.weeks.length * (CELL + GAP);
  const hgt = TOP + 7 * (CELL + GAP);
  const days = grid.weeks.reduce((n, col) => n + col.filter((c) => c.n > 0).length, 0);
  const summary = grid.total
    ? reviewsText(grid.total) + ' on ' + days + (days === 1 ? ' day' : ' days') + ' in the last ' + grid.weeks.length + ' weeks. Busiest day: ' + grid.max + '.'
    : 'No reviews in the last ' + grid.weeks.length + ' weeks.';

  const svg = se('svg', { viewBox: '0 0 ' + w + ' ' + hgt, class: 'heat', role: 'img', 'aria-label': (opts.label ? opts.label + '. ' : 'Study calendar. ') + summary });
  grid.months.forEach((m) => {
    if (m.col > grid.weeks.length - 2 && grid.months.length > 1) return;
    svg.appendChild(se('text', { x: LEFT + m.col * (CELL + GAP), y: 7, class: 'heat-t' }, MONTHS[m.month - 1]));
  });
  [['M', 1], ['W', 3], ['F', 5]].forEach((d) => svg.appendChild(se('text', { x: 0, y: TOP + d[1] * (CELL + GAP) + CELL - 1, class: 'heat-t' }, d[0])));
  grid.weeks.forEach((col, i) => col.forEach((cell, r) => {
    if (cell.future) return;
    const rect = se('rect', {
      x: LEFT + i * (CELL + GAP), y: TOP + r * (CELL + GAP), width: CELL, height: CELL, rx: 1.5,
      class: 'hm hm-' + cell.level + (cell.date === today ? ' hm-today' : ''), 'data-date': cell.date, 'data-n': cell.n
    });
    rect.appendChild(se('title', {}, L.formatDate(cell.date) + ': ' + reviewsText(cell.n)));
    svg.appendChild(rect);
  }));

  const read = document.createElement('p');
  read.className = 'heat-read';
  read.setAttribute('aria-live', 'polite');
  read.textContent = summary;
  svg.addEventListener('click', (e) => {
    const t = e.target.closest ? e.target.closest('rect.hm') : null;
    if (!t) { read.textContent = summary; return; }
    read.textContent = L.formatDate(t.getAttribute('data-date')) + ': ' + reviewsText(Number(t.getAttribute('data-n')));
  });

  const legend = document.createElement('div');
  legend.className = 'heat-legend';
  legend.setAttribute('aria-hidden', 'true');
  legend.append('Less');
  for (let i = 0; i <= 4; i++) {
    const s = document.createElement('span');
    s.className = 'hm-key hm-' + i;
    legend.appendChild(s);
  }
  legend.append('More');

  const wrap = document.createElement('div');
  wrap.className = 'heat-wrap';
  if (opts.div) wrap.setAttribute('data-hm', opts.div);
  const scroll = document.createElement('div');
  scroll.className = 'heat-scroll';
  scroll.appendChild(svg);
  const foot = document.createElement('div');
  foot.className = 'heat-foot';
  foot.append(read, legend);
  wrap.append(scroll, foot);
  return wrap;
}

/* ---------- Mastery bars ---------- */

function pct(x) { return Math.round(x * 100); }

function bar(label, share, cls) {
  const row = document.createElement('div');
  row.className = 'mb-row';
  const l = document.createElement('span');
  l.className = 'mb-l';
  l.textContent = label;
  const track = document.createElement('div');
  track.className = 'mb-track';
  track.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('span');
  fill.className = 'mb-fill ' + cls;
  fill.style.width = share === null ? '0%' : pct(share) + '%';
  track.appendChild(fill);
  const n = document.createElement('span');
  n.className = 'mb-n';
  n.textContent = share === null ? '—' : pct(share) + '%';
  row.append(l, track, n);
  return row;
}

/*
  One block per topic. Cards bar: share of the topic's cards in box 4 or 5.
  Quiz bar: right answers over answers. A dash means nothing to measure yet.
*/
export function masteryEl(rows) {
  const list = document.createElement('ul');
  list.className = 'mastery';
  rows.forEach((r) => {
    const li = document.createElement('li');
    li.className = 'mb';
    const head = document.createElement('div');
    head.className = 'mb-head';
    const name = document.createElement('span');
    name.className = 'mb-name';
    name.textContent = r.name;
    const sub = document.createElement('span');
    sub.className = 'mb-sub';
    sub.textContent = r.cards ? r.strong + ' of ' + r.cards + ' in box 4–5' : 'no cards';
    head.append(name, sub);
    li.append(head, bar('CARDS', r.cardShare, 'mb-cards'));
    if (r.questions) li.appendChild(bar('QUIZ', r.quizAccuracy, 'mb-quiz'));
    li.setAttribute('aria-label', r.name + ': ' + (r.cardShare === null ? 'no cards' : pct(r.cardShare) + ' percent of cards in box 4 to 5') +
      (r.questions ? ', quiz ' + (r.quizAccuracy === null ? 'not answered yet' : pct(r.quizAccuracy) + ' percent correct') : ''));
    list.appendChild(li);
  });
  return list;
}
