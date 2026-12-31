import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from './helpers/render.mjs';
import { start } from './helpers/exam-screen.mjs';

test('a university’s pattern fills in the whole model test', async () => {
  const { ui, sent, save } = await start(); assert.match(ui.text(), /English 30 · Physics 20/); await save();
  const [path, exam] = sent[0]; assert.equal(path, 'exams');
  assert.deepEqual([exam.blueprintCode, exam.institutionCode, exam.categorySlug, exam.title, exam.durationSec, exam.parts, 'negativeMark' in exam], ['bracu', 'BRACU', 'model_test', 'BRACU Model Test', 3000, undefined, false]); assert.equal(sent.length, 1, 'a draft is not published');
});

test('what is typed stays, and one part can be changed alone', async () => {
  const { ui, sent, field, save } = await start(); await ui.click(ui.button('Paper-wise')); await ui.click(ui.button('Physics')); await ui.click(ui.button('1st Paper'));
  await ui.fill(field('Title'), 'Weekly test'); await ui.fill(field('Vectors'), '5'); assert.equal(field('Number of questions').value, '30'); await ui.fill(field('Taken off'), '0.25'); await save('Save and publish');
  assert.deepEqual([sent[0][1].title, sent[0][1].parts.map((p) => p.count), sent[0][1].negativeMark, sent[1][0]], ['Weekly test', [5, 25], 0.25, 'exams/e1/publish']); assert.match(ui.text(), /“Weekly test” is published with 30 questions/);
});

test('too few questions block saving until the numbers fit; an exam at that time blocks only publishing', async () => {
  const have = 4; const { ui, field, save, sent } = await start({ check: (b) => answer({ slugFree: true, clash: { title: 'Old test', opensAt: '', closesAt: '' }, parts: (b.parts ?? []).map((p) => ({ title: p.title, wanted: p.count, found: Math.min(p.count, have) })) }) });
  await ui.click(ui.button('Paper-wise')); await ui.click(ui.button('Physics')); await ui.click(ui.button('1st Paper')); await ui.settle(700);
  assert.match(ui.text(), /Vectors has 4 of 25; Dynamics has 4 of 25/); assert.ok(ui.button('Save as draft').disabled);
  await ui.click(ui.button('Use what is there')); assert.equal(field('Number of questions').value, '8'); await ui.settle(700);
  assert.match(ui.text(), /“Old test” of the same category is open at that time/); assert.ok(ui.button('Save and publish').disabled); await save(); assert.equal(sent.length, 1);
});

test('nothing is saved before the check has answered, and the check runs again after an exam is made', async () => {
  let let_go; let checks = 0; const free = () => answer({ slugFree: true, clash: null, parts: [] });
  const { ui, sent, save } = await start({ check: () => (++checks === 1 ? new Promise((r) => { let_go = () => r(free()); }) : free()) });
  await ui.settle(700); assert.match(ui.text(), /Checking the paper/); assert.ok(ui.button('Save as draft').disabled); assert.ok(ui.button('Save and publish').disabled);
  let_go(); await ui.settle(); await save(); assert.equal(sent.length, 1); await ui.settle(700); assert.equal(checks, 2);
});

test('the time can be cleared and typed again', async () => {
  const { ui, sent, field, save } = await start(); await ui.fill(field('Time to answer'), ''); assert.equal(field('Time to answer').value, ''); assert.match(ui.text(), /1 to 300 whole minutes/); assert.ok(ui.button('Save as draft').disabled);
  await ui.fill(field('Time to answer'), '45'); await save(); assert.equal(sent[0][1].durationSec, 2700);
});
