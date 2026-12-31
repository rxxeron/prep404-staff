import assert from 'node:assert/strict';
import test from 'node:test';
import { start } from './helpers/exam-screen.mjs';

const pick = (ui, text) => ui.click([...ui.host.querySelectorAll('input[type=checkbox]')].find((c) => c.closest('label').textContent.includes(text)));
const made = (sent) => sent.filter(([p]) => p === 'exams').map(([, e]) => [e.title, e.level, e.parts.map((p) => [p.title, p.count])]);

test('a whole subject, chapters and topics; a new exam starts with fresh suggestions', async () => {
  const { ui, sent, field, save } = await start();
  await ui.click(ui.button('Subject-wise')); await ui.click(ui.button('Physics')); await ui.fill(field('Number of questions'), '9'); await save();
  await ui.click(ui.button('Chapter-wise')); await pick(ui, 'Vectors'); await pick(ui, 'Heat'); await ui.fill(field('Difficulty'), 'hard'); await save();
  await ui.click(ui.button('Topic-wise')); await pick(ui, 'Friction'); await save();
  assert.deepEqual(made(sent), [['Physics Subject Test', 'mixed', [['Vectors', 3], ['Dynamics', 3], ['Heat', 3]]], ['Physics: Vectors & Heat Chapter Test', 'hard', [['Vectors', 13], ['Heat', 12]]], ['Physics: Friction Topic Test', 'mixed', [['Friction', 15]]]]);
});
