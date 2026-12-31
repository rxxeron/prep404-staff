import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';
import { curriculum } from './helpers/curriculum.mjs';

const { CurriculumTab } = await import('../src/components/curriculum-tab.tsx');
const start = async (props = {}) => {
  const sent = [];
  const ui = await mount(CurriculumTab, { token: 't', ...props }, (url, init) => {
    if (init?.method && init.method !== 'GET') { const body = JSON.parse(init.body); sent.push([init.method, new URL(url).pathname.split('/curriculum/')[1], body]); return answer({ id: 99, name: body.name }); }
    return answer({ subjects: curriculum });
  });
  const labelled = (text) => ui.host.querySelector(`[aria-label="${text}"]`);
  const field = (form, label) => [...form.querySelectorAll('label')].find((l) => l.textContent.startsWith(label)).querySelector('input, select');
  return { ui, sent, labelled, field };
};

test('the list shows subjects, chapters by paper and topics with their questions', async () => {
  const { ui, labelled } = await start();
  assert.match(ui.text(), /Physics3 chapters · 5 topics/); assert.match(ui.text(), /2\. Vectors.*1st Paper · 43 questions/); assert.match(ui.text(), /Empty one.*No questions/); assert.match(ui.text(), /2 in review/);
  await ui.click(ui.button('2nd Paper')); assert.doesNotMatch(ui.text(), /Dot product/); assert.match(ui.text(), /Entropy/);
  await ui.click(ui.button('All papers')); await ui.fill(labelled('Find a chapter or topic'), 'fric'); assert.match(ui.text(), /Friction/); assert.doesNotMatch(ui.text(), /Entropy/);
});

test('a chapter is added with its paper and the suggested number', async () => {
  const { ui, sent, labelled, field } = await start();
  await ui.click(ui.button('Add chapter')); const form = labelled('Add chapter');
  await ui.fill(field(form, 'Name in English'), 'vectors'); assert.match(form.textContent, /“Vectors” is already there/); assert.ok(form.querySelector('[type=submit]').disabled);
  await ui.fill(field(form, 'HSC paper'), '2'); assert.doesNotMatch(form.textContent, /already there/);
  await ui.fill(field(form, 'Name in English'), 'Magnetism'); await ui.click(ui.button('Use 2')); await ui.submit(form); await ui.settle();
  assert.deepEqual(sent, [['POST', 'chapters', { name: 'Magnetism', nameBn: null, paper: 2, chapterNumber: 2, subjectId: 1 }]]); assert.match(ui.text(), /Added the chapter “Magnetism”/); assert.equal(labelled('Add chapter'), null);
});

test('topics are added and renamed, subjects added', async () => {
  const { ui, sent, labelled, field } = await start();
  await ui.click(labelled('Add topic to Heat')); await ui.fill(field(labelled('Add topic'), 'Name in English'), 'Carnot engine'); await ui.fill(field(labelled('Add topic'), 'Name in Bangla'), 'কার্নো ইঞ্জিন'); await ui.submit(labelled('Add topic')); await ui.settle();
  await ui.click(labelled('Rename Friction')); await ui.fill(field(labelled('Rename topic'), 'Name in English'), 'Friction force'); await ui.submit(labelled('Rename topic')); await ui.settle();
  await ui.click(ui.button('Add subject')); await ui.fill(field(labelled('Add subject'), 'Name in English'), 'Statistics'); await ui.submit(labelled('Add subject')); await ui.settle();
  assert.deepEqual(sent, [['POST', 'topics', { name: 'Carnot engine', nameBn: 'কার্নো ইঞ্জিন', chapterId: 13 }], ['PUT', 'topics/103', { name: 'Friction force', nameBn: null }], ['POST', 'subjects', { name: 'Statistics' }]]);
});

test('who may only read sees no buttons to add or rename', async () => {
  const { ui } = await start({ canEdit: false }); assert.equal(ui.button('Add'), undefined); assert.equal(ui.button('Rename'), undefined); assert.match(ui.text(), /Ask an admin to add to it/);
});
