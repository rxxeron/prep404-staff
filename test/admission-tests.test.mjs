// The owner, 25 Dec: staff should be able to edit how every university's admission test looks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { AdmissionTests } = await import('../src/components/blueprints/admission-tests.tsx');
const { draftOfTest, payloadOfTest, problemOfTest } = await import('../src/lib/admission-tests.ts');

const nsu = (over = {}) => ({ code: 'nsu-unified', institutionCode: 'NSU', name: 'NSU Admission Test', programs: ['NSU_bba', 'NSU_cse'], minutes: 45, questions: 41, marks: null, timedSections: true, negativeMark: 0, calculator: false,
  viva: 'No viva.', note: null, confirmed: true, openPoints: [], source: 'Guide', sourceUrl: null, checkedOn: '2026-12-25',
  sections: [{ name: 'Grammar', kind: 'mcq', subjects: ['english'], questions: 40, minutes: 25 }, { name: 'Essay', kind: 'written', subjects: ['english'], questions: 1, minutes: 20, words: 250 }], ...over });
const university = { id: 1, code: 'NSU', name: 'North South University', kind: 'private_university', units: [], cycles: [], is_active: true,
  programs: [['bba', 'BBA'], ['cse', 'CSE'], ['arch', 'Architecture'], ['pharm', 'Pharmacy']].map(([slug, name]) => ({ slug, name, isActive: true })) };
const subjects = [{ code: 'english', name: 'English' }, { code: 'physics', name: 'Physics' }];

async function page(tests = [nsu(), nsu({ code: 'nsu-arch', name: 'NSU Architecture', programs: ['NSU_arch'] }), nsu({ code: 'ewu-x', institutionCode: 'EWU', name: 'EWU test', programs: ['EWU_bba'] })]) {
  const sent = []; let refuse = null;
  const ui = await mount(AdmissionTests, { token: 't', university, subjects }, (url, init) => {
    if (init?.method && init.method !== 'GET') { sent.push({ method: init.method, path: new URL(url, 'http://x').pathname.split('/').pop(), body: init.body && JSON.parse(init.body) }); return refuse ? new Response(JSON.stringify({ message: refuse }), { status: 409 }) : answer({}); }
    return answer({ exams: tests });
  });
  const by = (label) => ui.host.querySelector(`[aria-label="${label}"]`);
  const field = (label, inside = ui.host) => [...inside.querySelectorAll('form label, label')].find((x) => x.textContent.startsWith(label))?.querySelector('input,select,textarea');
  return { ...ui, sent, by, field, refuse: (m) => { refuse = m; } };
}

test('a university shows its own tests, and the programs that have none', async () => {
  const p = await page();
  assert.match(p.by('NSU Admission Test').textContent, /BBA, CSE.*Grammar.*40.*–.*25.*Whole test.*41.*–.*45.*each section has its own time · No negative marking · No calculator/s);
  assert.ok(p.by('NSU Architecture')); assert.doesNotMatch(p.text(), /EWU test/); assert.match(p.text(), /No test yet for: Pharmacy\./);
});

test('a test opens filled in and is saved whole, with what was changed', async () => {
  const p = await page(); await p.click(p.by('Edit test NSU Admission Test'));
  const form = p.by('Edit NSU Admission Test'); const first = p.by('Section 1');
  assert.equal(p.field('Code', form).disabled, true); assert.equal(p.field('Architecture', form).disabled, true, 'it sits another test'); assert.match(form.textContent, /Architecture\(NSU Architecture\)/);
  await p.fill(p.field('Minutes', first), '30'); await p.submit(form); await p.settle();
  assert.match(p.text(), /The sections take 50 minutes, but the test 45\./); assert.equal(p.sent.length, 0);
  await p.fill(p.field('Time in minutes', form), '50'); await p.fill(p.field('Marks', first), '40'); await p.click(p.field('Pharmacy', form)); await p.submit(form); await p.settle();
  assert.deepEqual(p.sent, [{ method: 'PUT', path: 'nsu-unified', body: { institutionCode: 'NSU', name: 'NSU Admission Test', programs: ['bba', 'cse', 'pharm'], minutes: 50, negativeMark: 0, calculator: false, paperLanguage: 'en', viva: 'No viva.', note: null,
    sections: [{ name: 'Grammar', kind: 'mcq', subjects: ['english'], questions: 40, marks: 40, minutes: 30 }, { name: 'Essay', kind: 'written', subjects: ['english'], questions: 1, minutes: 20, words: 250 }], openPoints: [], source: 'Guide', sourceUrl: null, checkedOn: '2026-12-25' } }]);
  assert.match(p.text(), /Saved NSU Admission Test\./); assert.equal(p.by('Edit NSU Admission Test'), null);
});

test('sections can be added, moved and taken away', async () => {
  const p = await page(); await p.click(p.by('Edit test NSU Admission Test')); await p.click(p.button('Add a section'));
  await p.fill(p.field('Section', p.by('Section 3')), 'Physics part'); await p.submit(p.by('Edit NSU Admission Test')); assert.match(p.text(), /Physics part: tick at least one subject/);
  await p.click(p.field('Physics', p.by('Section 3'))); await p.click(p.by('Move Physics part up')); await p.click(p.by('Remove Essay')); await p.submit(p.by('Edit NSU Admission Test')); await p.settle();
  assert.deepEqual(p.sent[0].body.sections.map((s) => [s.name, s.subjects]), [['Grammar', ['english']], ['Physics part', ['physics']]]);
});

test('a refusal is shown and nothing typed is lost; removing asks first', async () => {
  const p = await page(); p.refuse('one of these programs already sits "NSU Architecture"'); await p.click(p.by('Edit test NSU Admission Test')); await p.fill(p.field('Name', p.by('Edit NSU Admission Test')), 'New name');
  await p.submit(p.by('Edit NSU Admission Test')); await p.settle(); assert.match(p.text(), /already sits/); assert.equal(p.field('Name', p.by('Edit NSU Admission Test')).value, 'New name');
  p.refuse(null); await p.click(p.by('Remove test NSU Architecture')); assert.equal(p.sent.length, 1, 'nothing is removed before the question is answered');
  await p.click([...document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button')].find((b) => b.textContent.trim() === 'Remove')); assert.deepEqual([p.sent[1].method, p.sent[1].path], ['DELETE', 'nsu-arch']);
});

test('a value that no longer applies goes, instead of blocking the form out of sight', async () => {
  const p = await page([nsu({ minutes: null, sections: [{ name: 'Sciences', kind: 'mcq', subjects: ['english', 'physics'], choose: 1, questions: 10 }, { name: 'Essay', kind: 'written', subjects: ['english'], questions: 1, words: 250 }] })]);
  await p.click(p.by('Edit test NSU Admission Test')); await p.click(p.field('Physics', p.by('Section 1'))); assert.equal(p.field('Learner chooses', p.by('Section 1')), undefined);
  await p.fill(p.field('Words', p.by('Section 2')), 'many'); await p.fill(p.field('Type', p.by('Section 2')), 'mixed'); await p.submit(p.by('Edit NSU Admission Test')); await p.settle();
  assert.deepEqual(p.sent[0].body.sections, [{ name: 'Sciences', kind: 'mcq', subjects: ['english'], questions: 10 }, { name: 'Essay', kind: 'mixed', subjects: ['english'], questions: 1 }]);
});

test('nothing can be typed while it is being saved', async () => {
  const p = await page(); await p.click(p.by('Edit test NSU Admission Test')); const form = p.by('Edit NSU Admission Test'); const before = globalThis.fetch; let let_go; const wait = new Promise((r) => { let_go = r; });
  globalThis.fetch = async (url, init) => { if (init?.method === 'PUT') await wait; return before(url, init); };
  await p.submit(form); assert.equal(form.querySelector('fieldset').disabled, true); let_go(); await p.settle(); assert.equal(p.by('Edit NSU Admission Test'), null);
});

test('what the form reads it can send back unchanged, and says in words what is wrong', () => {
  const t = nsu({ sections: [{ name: 'Two of three', kind: 'mcq', subjects: ['english', 'physics'], choose: 1, questions: 50 }, { name: 'Reading', kind: 'mcq', subjects: ['english'], topics: ['reading_comprehension'], reading: true, estimate: 20 }, { name: 'Drawing', kind: 'drawing', subjects: [], questions: 2 }], openPoints: ['a', 'b'], sourceUrl: 'https://nsu.edu', paperLanguage: 'any' });
  const d = draftOfTest(t); const sent = JSON.parse(JSON.stringify(payloadOfTest(d, 'NSU'))); assert.deepEqual([sent.sections, sent.openPoints, sent.sourceUrl, sent.paperLanguage], [t.sections, ['a', 'b'], 'https://nsu.edu', 'any']);
  assert.equal(problemOfTest(d, []), null);
  for (const [change, words] of [[{ name: '' }, /name/], [{ code: 'A B' }, /code/], [{ programs: [] }, /programs/], [{ minutes: '5' }, /between 10 and 400/], [{ negative: 'x' }, /wrong answer/], [{ source: '' }, /come from/], [{ sourceUrl: 'http://x.y' }, /https/], [{ checkedOn: '' }, /day/]]) assert.match(problemOfTest({ ...d, ...change }, []), words);
  assert.match(problemOfTest(d, ['nsu-unified']), /already in use/);
  assert.match(problemOfTest({ ...d, minutes: '45', sections: d.sections.map((s, i) => ({ ...s, minutes: i ? '' : '60' })) }, []), /take 60 minutes, but the test 45/);
});
