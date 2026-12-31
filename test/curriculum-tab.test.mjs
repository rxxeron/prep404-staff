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

test('late answers do not undo newer work, and an error goes away when the name changes', async () => {
  const waiting = []; let lists = 0; let refuse = false;
  const ui = await mount(CurriculumTab, { token: 't' }, (url, init) => {
    if (init?.method === 'POST') { if (refuse) return new Response(JSON.stringify({ error: 'already_exists', message: 'taken' }), { status: 409, headers: { 'content-type': 'application/json' } }); return new Promise((r) => waiting.push(() => r(answer({ id: 99, name: JSON.parse(init.body).name })))); }
    lists++; const mine = lists; const old = answer({ subjects: curriculum }); const now = answer({ subjects: [...curriculum, { id: 99, code: 'x', name: 'Statistics', chapters: [] }] });
    return mine === 1 ? new Promise((r) => waiting.push(() => r(old))) : now;
  });
  const form = () => ui.host.querySelector('[aria-label="Add subject"]'); const name = () => form().querySelector('input');
  await ui.click(ui.button('Add subject')); await ui.fill(name(), 'Statistics'); await ui.submit(form());
  await ui.click(ui.button('Cancel')); await ui.click(ui.button('Add subject')); await ui.click(ui.button('Add subject')); await ui.fill(name(), 'Logic');
  waiting[1](); await ui.settle(); assert.equal(name().value, 'Logic', 'the newer form stays open'); assert.match(ui.text(), /Statistics0 chapters/);
  waiting[0](); await ui.settle(); assert.match(ui.text(), /Statistics0 chapters/, 'the older list does not come back');
  await ui.submit(form()); await ui.click(ui.button('Add subject')); waiting[2](); await ui.settle(); assert.equal(form(), null, 'a second click on the same button does not keep the form open');
  await ui.click(ui.button('Add subject')); await ui.fill(name(), 'Logic');
  refuse = true; await ui.submit(form()); await ui.settle(); assert.ok(form().querySelector('[role=alert]')); await ui.fill(name(), 'Logic two'); assert.equal(form().querySelector('[role=alert]'), null);
});
