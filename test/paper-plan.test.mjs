import assert from 'node:assert/strict';
import test from 'node:test';
import { curriculum } from './helpers/curriculum.mjs';
import { chapterLabel, emptyScope, partsOf, sameName, shareQuestions, similarNames, slugOf, suggestCategory, suggestTitle } from '../src/lib/paper-plan.ts';

const scope = (over) => ({ ...emptyScope, ...over });
const titles = (kind, over) => partsOf(kind, scope(over), curriculum).map((p) => [p.title, p.available]);

test('every kind of exam covers exactly what was chosen', () => {
  assert.deepEqual(titles('model', { subjectIds: [1, 2] }), [['Physics', 183], ['English', 500]]);
  assert.deepEqual(titles('paper', { subjectIds: [1], paper: 1 }), [['Vectors', 43], ['Dynamics', 60]]);
  assert.deepEqual(titles('paper', { subjectIds: [1] }), []);
  assert.deepEqual(titles('subject', { subjectIds: [1] }).map((x) => x[0]), ['Vectors', 'Dynamics', 'Heat']);
  assert.deepEqual(titles('chapter', { chapterIds: [13, 21] }).map((x) => x[0]), ['Heat', 'Grammar']);
  assert.deepEqual(titles('topic', { topicIds: [102, 105] }), [['Cross product', 3]], 'a topic without questions is left out');
});

test('questions are shared evenly, never more than a part has, and spread when there are few', () => {
  const p = (key, available) => ({ key, title: key, topicIds: [1], available });
  assert.deepEqual(shareQuestions([p('a', 40), p('b', 3), p('c', 40)], 25), { a: 11, b: 3, c: 11 });
  assert.deepEqual(shareQuestions([p('a', 2), p('b', 3)], 25), { a: 2, b: 3 });
  assert.deepEqual(shareQuestions([p('a', 9), p('b', 9), p('c', 9), p('d', 9)], 2), { a: 1, b: 0, c: 1, d: 0 });
  assert.deepEqual(shareQuestions([], 5), {});
  assert.equal(Object.values(shareQuestions([p('a', 900), p('b', 900)], 5000)).reduce((x, y) => x + y), 300);
});

test('titles, addresses and categories are suggested', () => {
  assert.equal(suggestTitle('paper', scope({ subjectIds: [1], paper: 2 }), curriculum), 'Physics 2nd Paper Test');
  assert.equal(suggestTitle('chapter', scope({ chapterIds: [11, 12] }), curriculum), 'Physics: Vectors & Dynamics Chapter Test');
  assert.equal(suggestTitle('topic', scope({ topicIds: [104] }), curriculum), 'Physics: Entropy Topic Test');
  assert.equal(suggestTitle('topic', scope({}), curriculum), '');
  assert.equal(slugOf('Physics: Vectors & Dynamics', '2027-01-05T10:00'), 'physics-vectors-dynamics-2027-01-05'); assert.equal(slugOf('পদার্থ'), 'exam');
  const cats = [{ slug: 'daily_live', name: 'Daily' }, { slug: 'section_exam', name: 'Section exam' }, { slug: 'model_test', name: 'Model test' }];
  assert.deepEqual([suggestCategory('model', cats), suggestCategory('chapter', cats), suggestCategory('topic', [])], ['model_test', 'section_exam', '']);
});

test('a chapter named with its number is not numbered twice', () => {
  assert.deepEqual(['Ch 2: Vectors', 'Vectors', 'Chemical change'].map((name) => chapterLabel({ name, chapterNumber: 2 })), ['Ch 2: Vectors', '2. Vectors', '2. Chemical change']);
  const named = structuredClone(curriculum); named[0].chapters[0].name = 'Ch 2: Vectors'; assert.equal(suggestTitle('chapter', scope({ chapterIds: [11] }), named), 'Physics: Vectors Chapter Test');
});

test('a name already there is noticed while typing', () => {
  assert.ok(sameName('dot-product', 'Dot Product')); assert.ok(!sameName('', '')); assert.ok(sameName('ভেক্টর', ' ভেক্টর'));
  assert.deepEqual(similarNames('product rule', ['Dot product', 'Friction']), ['Dot product']); assert.deepEqual(similarNames('do', ['Dot product']), []);
});

test('topics without questions are left out, and what is over the limit is said, not cut', async () => {
  const { overLimit } = await import('../src/lib/paper-plan.ts');
  const topic = (id, n) => ({ id, code: `t${id}`, name: `T${id}`, nameBn: null, questions: n, drawable: n, inReview: 0 });
  const of = (topics) => [{ id: 1, code: 's', name: 'S', chapters: [{ id: 1, code: 'c', name: 'C', nameBn: null, paper: 1, chapterNumber: 1, topics }] }];
  const list = Array.from({ length: 401 }, (_, i) => topic(i + 1, i === 400 ? 10 : 0));
  const [p] = partsOf('subject', { ...emptyScope, subjectIds: [1] }, of(list)); assert.deepEqual([p.topicIds, p.available], [[401], 10]);
  const many = Array.from({ length: 61 }, (_, i) => topic(i + 1, 5)); const parts = partsOf('topic', { ...emptyScope, topicIds: many.map((t) => t.id) }, of(many));
  assert.equal(parts.length, 61); assert.match(overLimit(parts), /at most 60 parts; this one has 61/); assert.equal(overLimit(parts.slice(1)), null);
  assert.match(overLimit(partsOf('subject', { ...emptyScope, subjectIds: [1] }, of(list.map((t) => ({ ...t, drawable: 1 }))))), /401 topics/);
});
