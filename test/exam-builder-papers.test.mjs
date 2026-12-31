import assert from 'node:assert/strict';
import test from 'node:test';
import { start } from './helpers/exam-screen.mjs';

const made = (sent) => sent.filter(([p]) => p === 'exams').map(([, e]) => [e.title, e.level, e.parts.map((p) => [p.title, p.count])]);

test('own subjects and one HSC paper', async () => {
  const { ui, sent, save } = await start();
  await ui.click(ui.button('Choose the subjects')); await ui.click(ui.button('Physics')); await ui.click(ui.button('English')); await save();
  await ui.click(ui.button('Paper-wise')); assert.match(ui.text(), /Choose a subject\./); assert.equal(ui.button('English'), undefined, 'English has no HSC papers'); await ui.click(ui.button('Physics')); await ui.click(ui.button('1st Paper')); await save();
  assert.deepEqual(made(sent), [['Physics & English Model Test', 'mixed', [['Physics', 50], ['English', 50]]], ['Physics 1st Paper Test', 'mixed', [['Vectors', 25], ['Dynamics', 25]]]]);
});
