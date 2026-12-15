import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.mjs';

const T = '2026-12-15';
const card = (id, topic) => ({ id, topic, front: 'F' + id, back: 'B' + id });

/* ---------- Dates ---------- */

test('addDays and daysBetween cross month and year ends', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(L.daysBetween('2026-12-15', '2027-01-14'), 30);
  assert.equal(L.daysBetween('2026-12-15', '2026-12-10'), -5);
});

test('isDateStr rejects bad dates', () => {
  assert.ok(L.isDateStr('2026-02-28'));
  assert.ok(!L.isDateStr('2026-02-30'));
  assert.ok(!L.isDateStr('26-02-28'));
  assert.ok(!L.isDateStr(null));
});

/* ---------- Leitner ---------- */

test('a new card answered right goes to box 2 and is due in 2 days', () => {
  const r = L.gradeCard(undefined, true, T);
  assert.deepEqual(r, { box: 2, due: '2026-12-17', n: 1, m: 0, last: T });
});

test('a new card missed goes to box 1 and is due tomorrow', () => {
  const r = L.gradeCard(undefined, false, T);
  assert.deepEqual(r, { box: 1, due: '2026-12-16', n: 1, m: 1, last: T });
});

test('right answers climb the boxes and stop at box 5', () => {
  let r;
  const boxes = [];
  for (let i = 0; i < 6; i++) { r = L.gradeCard(r, true, T); boxes.push(r.box); }
  assert.deepEqual(boxes, [2, 3, 4, 5, 5, 5]);
  assert.equal(r.due, L.addDays(T, 16));
  assert.equal(r.n, 6);
});

test('a miss drops any card to box 1 and counts the miss', () => {
  const r = L.gradeCard({ box: 5, due: '2027-01-01', n: 7, m: 1, last: '2026-12-01' }, false, T);
  assert.equal(r.box, 1);
  assert.equal(r.m, 2);
  assert.equal(r.n, 8);
  assert.equal(r.due, '2026-12-16');
});

test('isDue treats new cards, today, and past dates as due', () => {
  assert.ok(L.isDue(undefined, T));
  assert.ok(L.isDue({ box: 2, due: T }, T));
  assert.ok(L.isDue({ box: 2, due: '2026-12-01' }, T));
  assert.ok(!L.isDue({ box: 2, due: '2026-12-16' }, T));
});

test('dueCounts counts due, new, and the next due date', () => {
  const cards = [card('a', 't1'), card('b', 't1'), card('c', 't2'), card('d', 't2')];
  const progress = {
    a: { box: 2, due: '2026-12-20', n: 1, m: 0 },
    b: { box: 1, due: '2026-12-10', n: 2, m: 1 },
    c: { box: 3, due: '2026-12-18', n: 1, m: 0 }
  };
  assert.deepEqual(L.dueCounts(cards, progress, T), { total: 4, due: 2, fresh: 1, next: '2026-12-18' });
  assert.deepEqual(L.dueCounts(cards, progress, T, 't1'), { total: 2, due: 1, fresh: 0, next: '2026-12-20' });
});

test('buildSession orders due cards first, oldest due first, then new', () => {
  const cards = [card('a', 't1'), card('b', 't1'), card('c', 't1'), card('d', 't1')];
  const progress = {
    b: { box: 1, due: '2026-12-14', n: 1, m: 1 },
    c: { box: 2, due: '2026-12-10', n: 1, m: 0 },
    d: { box: 3, due: '2026-12-30', n: 1, m: 0 }
  };
  assert.deepEqual(L.buildSession(cards, progress, { today: T }), ['c', 'b', 'a']);
});

test('buildSession filters by topic and honors the limit', () => {
  const cards = [card('a', 't1'), card('b', 't2'), card('c', 't1'), card('d', 't1')];
  assert.deepEqual(L.buildSession(cards, {}, { today: T, topic: 't1', limit: 2 }), ['a', 'c']);
  assert.deepEqual(L.buildSession(cards, {}, { today: T, topic: 'all' }), ['a', 'b', 'c', 'd']);
});

test('weak mode puts the highest miss rate first and ignores due dates', () => {
  const cards = [card('a', 't'), card('b', 't'), card('c', 't')];
  const progress = {
    a: { box: 4, due: '2027-01-01', n: 4, m: 0 },
    b: { box: 1, due: '2027-01-01', n: 4, m: 3 },
    c: { box: 2, due: '2027-01-01', n: 2, m: 1 }
  };
  assert.deepEqual(L.buildSession(cards, progress, { today: T, mode: 'weak' }), ['b', 'c', 'a']);
});

test('all mode lists the lowest boxes first', () => {
  const cards = [card('a', 't'), card('b', 't'), card('c', 't')];
  const progress = { a: { box: 5, n: 1, m: 0 }, b: { box: 2, n: 1, m: 0 } };
  assert.deepEqual(L.buildSession(cards, progress, { today: T, mode: 'all' }), ['c', 'b', 'a']);
});

/* ---------- Stats and weak topics ---------- */

test('weakTopics ranks by miss rate and needs 3 reviews', () => {
  const topics = [{ id: 'x', name: 'Alpha' }, { id: 'y', name: 'Beta' }, { id: 'z', name: 'Gamma' }, { id: 'w', name: 'Delta' }];
  const cards = [card('1', 'x'), card('2', 'x'), card('3', 'y'), card('4', 'z'), card('5', 'w')];
  const progress = {
    1: { box: 1, n: 2, m: 1 }, 2: { box: 1, n: 2, m: 1 },  // x: 4 reviews, 2 misses, 50%
    3: { box: 1, n: 4, m: 3 },                              // y: 75%
    4: { box: 1, n: 2, m: 2 },                              // z: only 2 reviews, left out
    5: { box: 5, n: 3, m: 0 }                               // w: 0%
  };
  const rows = L.weakTopics(topics, cards, progress);
  assert.deepEqual(rows.map((r) => r.id), ['y', 'x', 'w']);
  assert.equal(rows[0].rate, 0.75);
  assert.equal(rows[1].reviews, 4);
});

test('weakTopics breaks ties by reviews, then name', () => {
  const topics = [{ id: 'a', name: 'B topic' }, { id: 'b', name: 'A topic' }, { id: 'c', name: 'C topic' }];
  const cards = [card('1', 'a'), card('2', 'b'), card('3', 'c')];
  const progress = { 1: { box: 1, n: 4, m: 2 }, 2: { box: 1, n: 4, m: 2 }, 3: { box: 1, n: 6, m: 3 } };
  assert.deepEqual(L.weakTopics(topics, cards, progress).map((r) => r.id), ['c', 'b', 'a']);
});

test('weakTopics returns an empty list with no reviews', () => {
  assert.deepEqual(L.weakTopics([], [], {}), []);
});

test('divisionStats counts seen, mastered, accuracy, and boxes', () => {
  const cards = [card('1', 't'), card('2', 't'), card('3', 't')];
  const progress = { 1: { box: 5, n: 5, m: 1 }, 2: { box: 2, n: 3, m: 1 }, gone: { box: 3, n: 9, m: 9 } };
  const s = L.divisionStats(cards, progress, ['2026-12-14', '2026-12-15'], T);
  assert.equal(s.total, 3);
  assert.equal(s.seen, 2);
  assert.equal(s.unseen, 1);
  assert.equal(s.mastered, 1);
  assert.equal(s.accuracy, 75);
  assert.deepEqual(s.boxes, [0, 1, 0, 0, 1]);
  assert.equal(s.streak, 2);
  assert.equal(s.lastStudy, '2026-12-15');
});

test('divisionStats on an empty division', () => {
  const s = L.divisionStats([], {}, [], T);
  assert.equal(s.total, 0);
  assert.equal(s.accuracy, null);
  assert.equal(s.streak, 0);
  assert.equal(s.lastStudy, null);
});

test('streak counts back from today or yesterday', () => {
  assert.equal(L.streak(['2026-12-13', '2026-12-14', '2026-12-15'], T), 3);
  assert.equal(L.streak(['2026-12-13', '2026-12-14'], T), 2);
  assert.equal(L.streak(['2026-12-12', '2026-12-14'], T), 1);
  assert.equal(L.streak(['2026-12-10'], T), 0);
  assert.equal(L.streak([], T), 0);
});

test('addStudyDay keeps the list sorted and unique', () => {
  assert.deepEqual(L.addStudyDay(['2026-12-10'], T), ['2026-12-10', T]);
  assert.deepEqual(L.addStudyDay(['2026-12-10', T], T), ['2026-12-10', T]);
});

/* ---------- Exam ---------- */

test('countdown words', () => {
  assert.equal(L.countdown('2026-12-25', T).text, 'In 10 days');
  assert.equal(L.countdown('2026-12-16', T).text, 'Tomorrow');
  assert.equal(L.countdown('2026-12-15', T).text, 'Today');
  assert.equal(L.countdown('2026-12-14', T).text, 'Yesterday');
  assert.equal(L.countdown('2026-12-10', T).text, '5 days ago');
  assert.equal(L.countdown('', T), null);
  assert.equal(L.countdown('2026-12-25', T).days, 10);
});

test('effectiveStatus follows the data unless the learner sets it', () => {
  assert.equal(L.effectiveStatus({}, false), 'none');
  assert.equal(L.effectiveStatus({}, true), 'studying');
  assert.equal(L.effectiveStatus({ date: '2027-01-10' }, false), 'scheduled');
  assert.equal(L.effectiveStatus({ date: '2027-01-10', status: 'passed' }, true), 'passed');
  assert.equal(L.effectiveStatus({ status: 'bogus' }, false), 'none');
});

test('sanitizeExam drops bad values', () => {
  const e = L.sanitizeExam({ date: '2026-13-01', status: 'x', passedDate: '2026-12-01', notes: 5 });
  assert.deepEqual(e, { date: '', status: '', passedDate: '2026-12-01', notes: '' });
});

test('faceLine', () => {
  assert.equal(L.faceLine({ date: '2026-12-25' }, 'scheduled', T), 'Exam in 10 days');
  assert.equal(L.faceLine({ date: '2026-12-16' }, 'scheduled', T), 'Exam tomorrow');
  assert.equal(L.faceLine({}, 'none', T), '');
  assert.equal(L.faceLine({ passedDate: '2026-11-03' }, 'passed', T), 'Passed Nov 3, 2026');
  assert.equal(L.faceLine({ date: '2026-12-25' }, 'passed', T), '');
});

/* ---------- CSV ---------- */

test('parseCSV handles quotes, commas, doubled quotes, and line breaks in cells', () => {
  const rows = L.parseCSV('a,"b, c","say ""hi"""\r\n"x\ny",2,3\n');
  assert.deepEqual(rows.map((r) => r.cells), [['a', 'b, c', 'say "hi"'], ['x\ny', '2', '3']]);
  assert.equal(rows[0].line, 1);
  assert.equal(rows[1].line, 2);
});

test('parseCSV skips blank lines, strips a BOM, and tracks line numbers', () => {
  const rows = L.parseCSV('﻿a,b,c\n\n\nd,e,f');
  assert.deepEqual(rows.map((r) => r.cells[0]), ['a', 'd']);
  assert.equal(rows[1].line, 4);
});

test('parseCSV reads tab-separated text', () => {
  const rows = L.parseCSV('t\tf\tb\nt2\tf2\tb2');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1].cells, ['t2', 'f2', 'b2']);
});

test('csvToContent builds topics and cards, and skips a header', () => {
  const r = L.csvToContent('topic,front,back\nAlpha,Q1,A1\nAlpha,Q2,A2\nBeta,Q3,A3,Some source', 'pcm');
  assert.deepEqual(r.topics, [{ id: 'alpha', name: 'Alpha' }, { id: 'beta', name: 'Beta' }]);
  assert.equal(r.cards.length, 3);
  assert.equal(r.cards[0].topic, 'alpha');
  assert.equal(r.cards[2].source, 'Some source');
  assert.deepEqual(r.errors, []);
});

test('csvToContent reports short rows and empty sides with line numbers', () => {
  const r = L.csvToContent('A,Q1,A1\nB,only two\nC,,A3\nC,Q4,A4', 'pcm');
  assert.equal(r.cards.length, 2);
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3]);
});

test('csv card ids are stable, so importing twice does not duplicate', () => {
  const a = L.csvToContent('T,Q,A', 'pcm');
  const b = L.csvToContent('T,Q,A', 'pcm');
  assert.equal(a.cards[0].id, b.cards[0].id);
  assert.match(a.cards[0].id, /^pcm-/);
  const merged = L.mergeContent(a, b);
  assert.equal(merged.cards.length, 1);
});

test('csv with a blank topic uses General', () => {
  const r = L.csvToContent(',Q,A', 'pcm');
  assert.equal(r.topics[0].name, 'General');
});

/* ---------- Import ---------- */

test('parseImport reads the JSON shape with topics and ids', () => {
  const text = JSON.stringify({
    division: 'pcm', topics: [{ id: 'fin', name: 'Finance' }],
    cards: [{ id: 'c1', topic: 'fin', front: 'Q', back: 'A', source: 'Book' }, { id: 'c2', topic: 'New topic', front: 'Q2', back: 'A2' }]
  });
  const r = L.parseImport(text, 'pcm');
  assert.ok(r.ok);
  assert.equal(r.kind, 'json');
  assert.deepEqual(r.topics.map((t) => t.id), ['fin', 'new-topic']);
  assert.equal(r.cards[0].source, 'Book');
  assert.equal(r.cards[1].topic, 'new-topic');
});

test('parseImport matches a topic by name too', () => {
  const r = L.parseImport(JSON.stringify({ topics: [{ id: 'fin', name: 'Finance' }], cards: [{ topic: 'finance', front: 'Q', back: 'A' }] }), 'pcm');
  assert.equal(r.cards[0].topic, 'fin');
  assert.equal(r.topics.length, 1);
});

test('parseImport accepts a bare array of cards', () => {
  const r = L.parseImport('[{"topic":"T","front":"Q","back":"A"}]', 'pa');
  assert.ok(r.ok);
  assert.match(r.cards[0].id, /^pa-/);
});

test('parseImport rejects another division, bad JSON, and empty input', () => {
  assert.ok(!L.parseImport('{"division":"pjm","cards":[{"front":"Q","back":"A"}]}', 'pcm').ok);
  assert.match(L.parseImport('{"division":"pjm","cards":[]}', 'pcm').message, /pjm/);
  assert.ok(!L.parseImport('{oops', 'pcm').ok);
  assert.ok(!L.parseImport('   ', 'pcm').ok);
  assert.ok(!L.parseImport('{"cards":"no"}', 'pcm').ok);
});

test('parseImport reports cards that miss a side and keeps the good ones', () => {
  const r = L.parseImport('{"cards":[{"topic":"T","front":"Q"},{"topic":"T","front":"Q2","back":"A2"}]}', 'pcm');
  assert.ok(r.ok);
  assert.equal(r.cards.length, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [1]);
});

test('parseImport falls back to CSV for other text', () => {
  const r = L.parseImport('Topic A,Q,A', 'pjm');
  assert.ok(r.ok);
  assert.equal(r.kind, 'csv');
});

test('parseImport returns extras from an export file', () => {
  const text = JSON.stringify({
    division: 'pcm', cards: [{ id: 'c1', topic: 'T', front: 'Q', back: 'A' }],
    progress: { c1: { box: 3, due: '2026-12-20', n: 4, m: 1, last: '2026-12-15' }, bad: { box: 9 } },
    exam: { date: '2027-01-10', status: 'scheduled' }, days: ['2026-12-15', 'nope']
  });
  const r = L.parseImport(text, 'pcm');
  assert.deepEqual(Object.keys(r.extras.progress), ['c1']);
  assert.equal(r.extras.exam.date, '2027-01-10');
  assert.deepEqual(r.extras.days, ['2026-12-15']);
});

/* ---------- Merge ---------- */

test('mergeContent replaces by id and appends new cards', () => {
  const file = { topics: [{ id: 't', name: 'T' }], cards: [{ id: 'a', topic: 't', front: 'old', back: 'x' }, { id: 'b', topic: 't', front: 'b', back: 'b' }] };
  const imported = { topics: [{ id: 't', name: 'T2' }, { id: 'u', name: 'U' }], cards: [{ id: 'a', topic: 't', front: 'new', back: 'x' }, { id: 'c', topic: 'u', front: 'c', back: 'c' }] };
  const m = L.mergeContent(file, imported);
  assert.deepEqual(m.cards.map((c) => c.id), ['a', 'b', 'c']);
  assert.equal(m.cards[0].front, 'new');
  assert.deepEqual(m.topics.map((t) => t.name), ['T2', 'U']);
});

test('mergeContent copes with missing sides', () => {
  assert.deepEqual(L.mergeContent(undefined, undefined), { topics: [], cards: [], quiz: [] });
  assert.equal(L.mergeContent({ topics: [], cards: [{ id: 'a' }] }, null).cards.length, 1);
});

test('mergeProgress keeps the record with more reviews', () => {
  const a = { x: { box: 2, n: 2, m: 0, last: '2026-12-01' }, y: { box: 1, n: 1, m: 1, last: '2026-12-01' } };
  const b = { x: { box: 4, n: 5, m: 1, last: '2026-12-10' }, y: { box: 3, n: 1, m: 0, last: '2026-12-05' }, z: { box: 1, n: 1, m: 1, last: '2026-12-02' } };
  const m = L.mergeProgress(a, b);
  assert.equal(m.x.box, 4);
  assert.equal(m.y.box, 3);
  assert.ok(m.z);
});

test('mergeDays unions and sorts', () => {
  assert.deepEqual(L.mergeDays(['2026-12-02', '2026-12-01'], ['2026-12-02', '2026-12-03']), ['2026-12-01', '2026-12-02', '2026-12-03']);
});

test('buildExport has the division shape plus progress', () => {
  const x = L.buildExport({ division: 'pcm', name: 'Practice Management', exportedAt: 'now', topics: [], cards: [], progress: {}, exam: {}, days: [] });
  assert.equal(x.placeholder, true);
  assert.equal(x.version, 1);
  assert.ok(Array.isArray(x.cards));
});

test('slug handles accents and symbols', () => {
  assert.equal(L.slug('Code & Zoning (IBC)'), 'code-zoning-ibc');
  assert.equal(L.slug('Café'), 'cafe');
  assert.equal(L.slug('!!!'), 'topic');
});

test('two topic names with the same slug get different ids', () => {
  const r = L.normalizeContent([], [{ topic: 'C++', front: 'q', back: 'a' }, { topic: 'C', front: 'q2', back: 'a2' }], 'pcm');
  assert.equal(r.topics.length, 2);
  assert.notEqual(r.topics[0].id, r.topics[1].id);
});

/* ---------- Shipped data, shared ids, global progress, practice ---------- */

import { readFileSync } from 'node:fs';
const IDS = ['pcm', 'pjm', 'pa', 'ppd', 'pdd', 'ce'];
const load = (id) => {
  const f = JSON.parse(readFileSync(new URL('../data/' + id + '.json', import.meta.url), 'utf8'));
  const n = L.normalizeContent(f.topics, f.cards, id, f.quiz);
  return { file: f, topics: n.topics, cards: n.cards, quiz: n.quiz, errors: n.errors };
};

test('every data file loads without errors and keeps its counts', () => {
  for (const id of IDS) {
    const d = load(id);
    assert.equal(d.file.division, id);
    assert.deepEqual(d.errors, [], id);
    assert.equal(d.cards.length, d.file.cards.length, id + ' cards');
    assert.equal(d.quiz.length, (d.file.quiz || []).length, id + ' quiz');
    assert.equal(d.topics.length, d.file.topics.length, id + ' topics');
    if (d.file.placeholder) assert.equal(d.cards.length + d.quiz.length, 0, id + ' placeholder is empty');
  }
});

test('pa, ppd, and pdd stay placeholders', () => {
  for (const id of ['pa', 'ppd', 'pdd']) assert.equal(load(id).file.placeholder, true);
  for (const id of ['pcm', 'pjm', 'ce']) assert.equal(load(id).file.placeholder, false);
});

test('shared cards and questions have one id in every division they name', () => {
  const all = Object.fromEntries(IDS.map((id) => [id, load(id)]));
  for (const kind of ['cards', 'quiz']) {
    const where = {};
    for (const id of IDS) for (const x of all[id][kind]) (where[x.id] = where[x.id] || []).push(id);
    for (const id of IDS) {
      for (const x of all[id][kind]) {
        const holders = where[x.id].slice().sort();
        if (holders.length > 1) assert.deepEqual((x.shared || []).slice().sort(), holders, x.id);
        else assert.ok(!x.shared || x.shared.length === 1, x.id);
        for (const d of x.shared || []) assert.ok(IDS.includes(d), x.id + ' names ' + d);
      }
    }
  }
});

test('every card and question points at a topic of its own file', () => {
  for (const id of IDS) {
    const d = load(id);
    const t = new Set(d.topics.map((x) => x.id));
    d.cards.forEach((c) => assert.ok(t.has(c.topic), c.id));
    d.quiz.forEach((q) => assert.ok(t.has(q.topic), q.id));
    d.quiz.forEach((q) => { assert.equal(q.opts.length, 4); assert.ok(q.correct >= 0 && q.correct < 4); });
    d.cards.forEach((c) => assert.ok(c.source, c.id + ' has a source'));
  }
});

test('one review of a shared card counts on every division that has it', () => {
  const pcm = load('pcm');
  const pjm = load('pjm');
  const shared = pcm.cards.find((c) => c.shared && c.shared.includes('pjm'));
  assert.ok(shared);
  const progress = { [shared.id]: L.gradeCard(undefined, true, T) };
  assert.equal(L.divisionStats(pcm.cards, progress, [], T).seen, 1);
  assert.equal(L.divisionStats(pjm.cards, progress, [], T).seen, 1);
  // It is not due on either face the same day.
  assert.equal(L.dueCounts(pcm.cards, progress, T).due, pcm.cards.length - 1);
  assert.equal(L.dueCounts(pjm.cards, progress, T).due, pjm.cards.length - 1);
  const s = L.buildSession(pjm.cards, progress, { today: T, limit: 500 });
  assert.ok(!s.includes(shared.id));
});

test('shared tags survive normalize and import', () => {
  const r = L.parseImport(JSON.stringify({ cards: [{ id: 'x', topic: 'T', front: 'Q', back: 'A', shared: ['PcM', 'pjm', 'pcm'] }] }), 'pcm');
  assert.deepEqual(r.cards[0].shared, ['pcm', 'pjm']);
});

test('gradeQuiz counts answers and correct answers', () => {
  let r = L.gradeQuiz(undefined, true, T);
  assert.deepEqual(r, { n: 1, c: 1, last: T });
  r = L.gradeQuiz(r, false, T);
  r = L.gradeQuiz(r, false, T);
  assert.deepEqual(r, { n: 3, c: 1, last: T });
});

test('divisionStats reports practice totals and accuracy', () => {
  const quiz = [{ id: 'q1', topic: 't' }, { id: 'q2', topic: 't' }, { id: 'q3', topic: 't' }];
  const qp = { q1: { n: 2, c: 1 }, q2: { n: 2, c: 2 }, other: { n: 9, c: 0 } };
  const s = L.divisionStats([], {}, [], T, quiz, qp);
  assert.equal(s.quizTotal, 3);
  assert.equal(s.quizSeen, 2);
  assert.equal(s.quizAnswered, 4);
  assert.equal(s.quizCorrect, 3);
  assert.equal(s.quizAccuracy, 75);
  assert.equal(L.divisionStats([], {}, [], T).quizAccuracy, null);
});

test('quiz misses feed the weak topics ranking', () => {
  const topics = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
  const cards = [card('1', 'a'), card('2', 'b')];
  const progress = { 1: { box: 5, n: 4, m: 0 }, 2: { box: 5, n: 4, m: 0 } };
  const quiz = [{ id: 'q1', topic: 'a' }, { id: 'q2', topic: 'b' }];
  // Cards alone: both topics are 0%.
  assert.deepEqual(L.weakTopics(topics, cards, progress).map((r) => r.rate), [0, 0]);
  const rows = L.weakTopics(topics, cards, progress, { quiz, quizProgress: { q1: { n: 4, c: 0 }, q2: { n: 4, c: 4 } } });
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b']);
  assert.equal(rows[0].reviews, 8);
  assert.equal(rows[0].misses, 4);
  assert.equal(rows[0].rate, 0.5);
  assert.equal(rows[0].questions, 1);
});

test('a topic with only quiz reviews can rank, and needs 3 answers', () => {
  const quiz = [{ id: 'q1', topic: 'a' }];
  assert.equal(L.weakTopics([{ id: 'a', name: 'A' }], [], {}, { quiz, quizProgress: { q1: { n: 2, c: 0 } } }).length, 0);
  assert.equal(L.weakTopics([{ id: 'a', name: 'A' }], [], {}, { quiz, quizProgress: { q1: { n: 3, c: 0 } } }).length, 1);
});

test('buildQuizSession puts unseen first, then the most missed', () => {
  const quiz = [{ id: 'a', topic: 't' }, { id: 'b', topic: 't' }, { id: 'c', topic: 't' }, { id: 'd', topic: 'u' }];
  const qp = { a: { n: 4, c: 4, last: T }, b: { n: 4, c: 1, last: T } };
  assert.deepEqual(L.buildQuizSession(quiz, qp, {}), ['c', 'd', 'b', 'a']);
  assert.deepEqual(L.buildQuizSession(quiz, qp, { topic: 't', limit: 2 }), ['c', 'b']);
});

test('sanitizeQuizProgress drops bad records', () => {
  const r = L.sanitizeQuizProgress({ ok: { n: 3, c: 2, last: T }, bad1: { n: 1, c: 2 }, bad2: { n: 0, c: 0 }, bad3: 5 });
  assert.deepEqual(Object.keys(r), ['ok']);
});

test('import reads a quiz list and reports bad questions', () => {
  const good = { id: 'q1', topic: 'T', q: 'Q?', opts: ['a', 'b', 'c', 'd'], correct: 2, exp: 'Because.', shared: ['pcm', 'ce'] };
  const bad = { id: 'q2', topic: 'T', q: 'Q?', opts: ['a', 'b'], correct: 5 };
  const r = L.parseImport(JSON.stringify({ division: 'pcm', cards: [], quiz: [good, bad], quizProgress: { q1: { n: 2, c: 1, last: T } } }), 'pcm');
  assert.ok(r.ok);
  assert.equal(r.quiz.length, 1);
  assert.deepEqual(r.quiz[0].shared, ['pcm', 'ce']);
  assert.equal(r.errors.length, 1);
  assert.equal(r.extras.quizProgress.q1.c, 1);
});

test('mergeContent merges quiz by id', () => {
  const m = L.mergeContent({ topics: [], cards: [], quiz: [{ id: 'a', q: 'old' }] }, { topics: [], cards: [], quiz: [{ id: 'a', q: 'new' }, { id: 'b', q: 'b' }] });
  assert.deepEqual(m.quiz.map((x) => x.q), ['new', 'b']);
});

test('export carries quiz and practice records', () => {
  const x = L.buildExport({ division: 'pcm', name: 'n', exportedAt: 'now', topics: [], cards: [], quiz: [{ id: 'q' }], progress: {}, quizProgress: { q: { n: 1, c: 1 } }, exam: {}, days: [] });
  assert.equal(x.placeholder, false);
  assert.equal(x.quiz.length, 1);
  assert.ok(x.quizProgress.q);
});
