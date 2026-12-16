import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.mjs';

const T = '2026-12-15'; // a Tuesday

/* ---------- Day counts and migration ---------- */

test('sanitizeCounts keeps good days and drops junk', () => {
  const c = L.sanitizeCounts({ '2026-12-01': 4, '2026-12-02': 0, '2026-12-03': -1, '2026-12-04': 1.5, 'nope': 3, '2026-02-30': 2, '2026-12-05': '7' });
  assert.deepEqual(c, { '2026-12-01': 4, '2026-12-05': 7 });
  assert.deepEqual(L.sanitizeCounts(null), {});
  assert.deepEqual(L.sanitizeCounts([1, 2]), {});
});

test('old saves with only a days list migrate to a count of 1 per day', () => {
  const days = ['2026-12-10', '2026-12-11', 'bad'];
  assert.deepEqual(L.migrateCounts(undefined, days), { '2026-12-10': 1, '2026-12-11': 1 });
  assert.deepEqual(L.migrateCounts(null, []), {});
});

test('migrateCounts keeps real counts and only fills the gaps', () => {
  const out = L.migrateCounts({ '2026-12-10': 9 }, ['2026-12-10', '2026-12-11']);
  assert.deepEqual(out, { '2026-12-10': 9, '2026-12-11': 1 });
});

test('bumpCount adds to a day without changing the input', () => {
  const a = { '2026-12-14': 2 };
  const b = L.bumpCount(a, T);
  const c = L.bumpCount(b, T);
  assert.deepEqual(a, { '2026-12-14': 2 });
  assert.equal(c[T], 2);
  assert.equal(L.bumpCount({}, T, 5)[T], 5);
});

test('counts are trimmed to the last 400 days', () => {
  let c = {};
  for (let i = 0; i < 450; i++) c = L.bumpCount(c, L.addDays('2025-01-01', i));
  assert.equal(Object.keys(c).length, L.COUNT_KEEP_DAYS);
  assert.ok(!c['2025-01-01']);
  assert.ok(c[L.addDays('2025-01-01', 449)]);
});

test('mergeCounts keeps the larger count per day and sumCounts adds divisions', () => {
  assert.deepEqual(L.mergeCounts({ '2026-12-01': 3, '2026-12-02': 1 }, { '2026-12-01': 5, '2026-12-03': 2 }),
    { '2026-12-01': 5, '2026-12-02': 1, '2026-12-03': 2 });
  assert.deepEqual(L.sumCounts([{ a: 1, b: 2 }, { b: 3 }, null]), { a: 1, b: 5 });
});

test('export carries counts and import reads them back; old exports without counts still load', () => {
  const info = { division: 'pcm', name: 'x', exportedAt: 'now', topics: [], cards: [{ id: 'c1', topic: 't', front: 'f', back: 'b' }], quiz: [], progress: {}, exam: null, days: [T], counts: { [T]: 6 } };
  const ex = L.buildExport(info);
  assert.deepEqual(ex.counts, { [T]: 6 });
  const back = L.jsonToContent(JSON.parse(JSON.stringify(ex)), 'pcm');
  assert.ok(back.ok);
  assert.deepEqual(back.extras.counts, { [T]: 6 });
  const old = Object.assign({}, ex);
  delete old.counts;
  const back2 = L.jsonToContent(old, 'pcm');
  assert.ok(back2.ok);
  assert.deepEqual(back2.extras.counts, {});
  assert.deepEqual(L.migrateCounts(back2.extras.counts, back2.extras.days), { [T]: 1 });
});

/* ---------- Heatmap binning ---------- */

test('weekday is 0 for Sunday', () => {
  assert.equal(L.weekday('2026-12-13'), 0);
  assert.equal(L.weekday(T), 2);
  assert.equal(L.weekday('2026-12-19'), 6);
});

test('heatLevel splits 1..max into four steps and never rounds a review down to zero', () => {
  assert.equal(L.heatLevel(0, 20), 0);
  assert.equal(L.heatLevel(1, 20), 1);
  assert.equal(L.heatLevel(5, 20), 1);
  assert.equal(L.heatLevel(6, 20), 2);
  assert.equal(L.heatLevel(10, 20), 2);
  assert.equal(L.heatLevel(11, 20), 3);
  assert.equal(L.heatLevel(15, 20), 3);
  assert.equal(L.heatLevel(16, 20), 4);
  assert.equal(L.heatLevel(20, 20), 4);
  assert.equal(L.heatLevel(1, 1), 4);
  assert.equal(L.heatLevel(3, 0), 0);
});

test('heatmapGrid has 26 weeks of 7 days ending in the week of today', () => {
  const g = L.heatmapGrid({ [T]: 8, '2026-12-14': 2, '2026-06-20': 4 }, T, 26);
  assert.equal(g.weeks.length, 26);
  assert.ok(g.weeks.every((c) => c.length === 7));
  const last = g.weeks[25];
  assert.equal(last[0].date, '2026-12-13');
  assert.equal(last[2].date, T);
  assert.equal(last[2].n, 8);
  assert.equal(last[2].level, 4);
  assert.equal(last[1].level, 1);
  assert.ok(last[3].future && last[6].future);
  assert.equal(last[3].level, 0);
  assert.equal(g.weeks[0][0].date, '2026-06-21');
  assert.equal(g.max, 8);
  assert.equal(g.total, 10);
});

test('heatmapGrid ignores reviews outside the window and in the future, and handles no data', () => {
  const g = L.heatmapGrid({ '2020-01-01': 50, '2026-12-17': 9 }, T, 26);
  assert.equal(g.max, 0);
  assert.equal(g.total, 0);
  assert.ok(g.weeks.every((c) => c.every((x) => x.level === 0)));
  assert.equal(L.heatmapGrid(undefined, T).weeks.length, 26);
});

test('heatmapGrid month labels mark the first column of each month', () => {
  const g = L.heatmapGrid({}, T, 26);
  assert.equal(g.months[0].col, 0);
  assert.equal(g.months[g.months.length - 1].month, 12);
  const cols = g.months.map((m) => m.col);
  assert.deepEqual(cols, cols.slice().sort((a, b) => a - b));
});

/* ---------- Mastery ---------- */

const topics = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'z', name: 'Empty' }];
const cards = [
  { id: 'c1', topic: 'a' }, { id: 'c2', topic: 'a' }, { id: 'c3', topic: 'a' }, { id: 'c4', topic: 'a' },
  { id: 'c5', topic: 'b' }
];
const quiz = [{ id: 'q1', topic: 'a' }, { id: 'q2', topic: 'a' }, { id: 'q3', topic: 'b' }];

test('topicMastery counts box 4 and 5 as strong', () => {
  const progress = {
    c1: { box: 5, n: 3, m: 0 }, c2: { box: 4, n: 2, m: 0 }, c3: { box: 3, n: 2, m: 1 }
  };
  const rows = L.topicMastery(topics, cards, progress, quiz, { q1: { n: 4, c: 3 }, q2: { n: 1, c: 1 } });
  assert.equal(rows.length, 2);
  const a = rows[0];
  assert.equal(a.id, 'a');
  assert.equal(a.cards, 4);
  assert.equal(a.strong, 2);
  assert.equal(a.seen, 3);
  assert.equal(a.cardShare, 0.5);
  assert.equal(a.answered, 5);
  assert.equal(a.quizAccuracy, 4 / 5);
  const b = rows[1];
  assert.equal(b.cardShare, 0);
  assert.equal(b.quizAccuracy, null);
});

test('topicMastery handles empty input and topics that only have questions', () => {
  assert.deepEqual(L.topicMastery([], [], {}, [], {}), []);
  const rows = L.topicMastery(topics, [], {}, quiz, { q3: { n: 2, c: 1 } });
  const b = rows.find((r) => r.id === 'b');
  assert.equal(b.cardShare, null);
  assert.equal(b.quizAccuracy, 0.5);
});

test('topicMastery lists unknown topic ids last, by id', () => {
  const rows = L.topicMastery(topics, [{ id: 'x', topic: 'mystery' }, ...cards], {}, [], {});
  assert.equal(rows[rows.length - 1].id, 'mystery');
  assert.equal(rows[rows.length - 1].name, 'mystery');
});

/* ---------- Face level ---------- */

test('levelPct climbs with the box and reaches 100 only when all cards are mastered', () => {
  assert.equal(L.levelPct([], {}), 0);
  assert.equal(L.levelPct(cards, {}), 0);
  assert.equal(L.levelPct([{ id: 'a' }, { id: 'b' }], { a: { box: 5 } }), 50);
  assert.equal(L.levelPct([{ id: 'a' }, { id: 'b' }], { a: { box: 5 }, b: { box: 5 } }), 100);
  assert.equal(L.levelPct([{ id: 'a' }], { a: { box: 2 } }), 40);
  assert.equal(L.levelPct([{ id: 'a' }], { a: { box: 9 } }), 0);
});
