// The owner, 24 Dec: "there is no way to see and edit an existing unit in the blueprint section, and the questions and marks are not
// clear". A unit could not be saved at all (the server refused the exam type), nor a pattern without a unit.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { UniversityBlueprintsTab } = await import('../src/components/university-blueprints-tab.tsx');
const { draftOf, factsOf, payloadOf, problemOf, totalsOf } = await import('../src/lib/patterns.ts');

const pattern = (over = {}) => ({
  code: 'bracu-cse', name: 'BRACU Engineering', description: null, semester: null, unit_id: 1, institution_code: 'BRACU', unit_code: 'SDS', is_active: true,
  requirements: { durationMinutes: 70, negativeMark: 0.25, calculatorAllowed: false, writtenEssayIncluded: true },
  question_types: [{ type: 'mcq', count: 45, marks: 90 }, { type: 'written_essay', count: 1, marks: 10 }],
  sections: [{ subjectCode: 'english', count: 30, marks: null }, { subjectCode: 'physics', count: 15, marks: null }],
  approved_by_subject: { english: 500, physics: 4 }, ...over,
});
const unit = (over = {}) => ({ id: 1, code: 'SDS', name: 'School of Data and Sciences', examFormat: { mode: 'paper' }, examDate: null, examDateSource: null, isActive: true, ...over });
const uni = (over = {}) => ({ id: 1, code: 'BRACU', name: 'BRAC University', kind: 'private_university', website: 'https://www.bracu.ac.bd', admission_url: null, campus: 'Dhaka', is_active: true, units: [unit(), unit({ code: 'BBS', name: 'Business School' })], cycles: [], ...over });

async function page(over = {}) {
  const sent = [];
  let refuse = null;
  const data = { institutions: [uni()], items: [pattern(), pattern({ code: 'daily', name: 'Daily exam', institution_code: null, unit_code: null, unit_id: null })],
    subjects: [{ code: 'english', name: 'English' }, { code: 'physics', name: 'Physics' }, { code: 'biology', name: 'Biology' }], ...over };
  const ui = await mount(UniversityBlueprintsTab, { token: 't' }, (url, init) => {
    if (init?.method === 'PUT') {
      sent.push({ path: decodeURIComponent(new URL(url, 'http://x').pathname.replace('/api/v2/management/', '')), body: JSON.parse(init.body) });
      return refuse ? new Response(JSON.stringify({ error: 'x', message: refuse }), { status: 400 }) : answer({});
    }
    return answer(data);
  });
  const by = (label) => ui.host.querySelector(`[aria-label="${label}"]`);
  const field = (label) => { const l = [...ui.host.querySelectorAll('form label')].find((x) => x.textContent.startsWith(label)); return l?.querySelector('input,select'); };
  return { ...ui, sent, by, field, refuse: (m) => { refuse = m; }, rows: (el) => [...el.querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.textContent.trim())) };
}

test('every unit shows its patterns, with questions and marks per subject and for the whole paper', async () => {
  const p = await page();
  const sds = p.by('Unit School of Data and Sciences');
  assert.deepEqual(p.rows(sds), [
    ['Subject', 'Questions', 'Marks each', 'Marks'],
    ['English', '30', '2', '60'],
    ['PhysicsOnly 4 approved questions in the bank', '15', '2', '30'],
    ['Written essay', '1', '–', '10'],
    ['Whole paper', '46', '', '100'],
  ]);
  assert.match(sds.textContent, /70 minutes · 0\.25 marks off for a wrong answer · No calculator/);
  assert.match(p.by('Unit Business School').textContent, /No exam pattern yet/);
  assert.doesNotMatch(p.text(), /Daily exam/, 'a pattern of nobody is not shown as this university\'s');
});

test('an existing unit opens with what is saved, and saving keeps what the form does not show', async () => {
  const p = await page();
  await p.click(p.by('Edit unit School of Data and Sciences'));
  assert.deepEqual([p.field('Code').value, p.field('Code').disabled, p.field('Name').value], ['SDS', true, 'School of Data and Sciences']);
  await p.fill(p.field('Name'), 'School of Data & Sciences');
  await p.fill(p.field('Exam date'), '2027-01-14');
  await p.submit(p.by('Edit unit School of Data and Sciences')); await p.settle();
  assert.match(p.text(), /An exam date needs the official page/);
  assert.equal(p.sent.length, 0);
  await p.fill(p.field('Official page'), 'https://admissions.bracu.ac.bd/dates');
  await p.submit(p.by('Edit unit School of Data and Sciences')); await p.settle();
  assert.deepEqual(p.sent, [{ path: 'catalog/institutions/BRACU/units/SDS',
    body: { name: 'School of Data & Sciences', examFormat: { mode: 'paper' }, examDate: '2027-01-14', examDateSource: 'https://admissions.bracu.ac.bd/dates', isActive: true } }]);
  assert.match(p.text(), /Saved School of Data & Sciences\./);
});

test('an existing pattern opens filled in, adds up while you type, and is saved whole', async () => {
  const p = await page();
  await p.click(p.by('Edit pattern BRACU Engineering'));
  const form = p.by('Edit BRACU Engineering');
  // the hidden heading of the last column once took no cell, and every box stood under the wrong word
  const grid = form.querySelector('.grid[class*="_"]'); const cells = [...grid.children];
  assert.deepEqual(cells.slice(0, 5).map((c) => c.textContent), ['Subject', 'Questions', 'Marks each', 'Marks', 'Remove']);
  assert.equal(cells.some((c) => c.classList.contains('sr-only')), false);
  assert.equal(cells.length % 5, 0);
  assert.deepEqual([p.by('Questions in English').value, p.by('Marks for each question in English').value, p.field('Time in minutes').value], ['30', '2', '70']);
  await p.fill(p.by('Marks for each question in Physics'), '1');
  assert.match(form.textContent, /Whole paper46\s*85/);
  await p.fill(p.by('Questions in Physics'), '');
  await p.submit(form); await p.settle();
  assert.match(p.text(), /between 1 and 100 questions/);
  await p.fill(p.by('Questions in Physics'), '20');
  assert.equal(p.by('Name of written part 1').value, 'Written essay');
  await p.submit(form); await p.settle();
  assert.deepEqual(p.sent, [{ path: 'blueprints/bracu-cse', body: {
    name: 'BRACU Engineering', isActive: true, institutionCode: 'BRACU', unitCode: 'SDS',
    requirements: { writtenEssayIncluded: true, durationMinutes: 70, negativeMark: 0.25, calculatorAllowed: false },
    questionTypes: [{ type: 'mcq', count: 50, marks: 80 }, { type: 'written_essay', count: 1, marks: 10 }],
    sections: [{ subjectCode: 'english', count: 30 }, { subjectCode: 'physics', count: 20, marks: 20 }] } }], 'English has no marks of its own on the server, and nobody gave it any');
});

test('semester and description can be written and changed', async () => {
  const p = await page({ items: [pattern({ semester: 'Fall 2026', description: 'Old words' })] });
  await p.click(p.by('Edit pattern BRACU Engineering'));
  assert.deepEqual([p.field('Semester').value, p.field('Description').value], ['Fall 2026', 'Old words']);
  await p.fill(p.field('Semester'), 'Spring 2027'); await p.fill(p.field('Description'), 'New words');
  await p.submit(p.by('Edit BRACU Engineering')); await p.settle();
  assert.deepEqual([p.sent[0].body.semester, p.sent[0].body.description], ['Spring 2027', 'New words']);
});

test('milestones somebody is arranging are still there after the pattern or its unit was opened and closed', async () => {
  const p = await page(); const data = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url).includes('/curriculum/') ? answer({ tree: [{ name: 'Physics', chapters: [{ name: 'Motion', topics: [{ id: 1, name: 'Speed' }] }] }] })
    : String(url).includes('milestone-maps/') ? answer({ blueprintCode: 'bracu-cse', version: 1, approvedVersion: 1, draft: false, milestones: [{ id: '1-1', title: { en: 'Motion', bn: 'গতি' }, topicIds: [1] }] }) : data(url, init));
  await p.click(p.by('Milestones of BRACU Engineering')); await p.fill(p.by('Milestone of Speed'), '');
  for (const edit of ['Edit pattern BRACU Engineering', 'Edit unit School of Data and Sciences']) {
    await p.click(p.by(edit)); assert.ok(p.by('Milestone of Speed').closest('[hidden]'), 'out of sight behind the form');
    await p.click([...p.host.querySelectorAll('form button')].find((b) => b.textContent === 'Cancel'));
    assert.equal(p.by('Milestone of Speed').value, ''); assert.equal(p.by('Milestone of Speed').closest('[hidden]'), null);
  }
  await p.click(p.by('Edit pattern BRACU Engineering')); assert.equal(p.field('Unit').disabled, true, 'moving it would lose them'); assert.match(p.text(), /Save them first/);
  await p.click([...p.host.querySelectorAll('form button')].find((b) => b.textContent === 'Cancel'));
});

test('a refusal is shown and nothing typed is lost', async () => {
  const p = await page(); p.refuse('unknown subject(s): physics');
  await p.click(p.by('Edit pattern BRACU Engineering'));
  await p.fill(p.field('Name'), 'My long new name');
  await p.submit(p.by('Edit BRACU Engineering')); await p.settle();
  assert.match(p.text(), /unknown subject\(s\): physics/);
  assert.equal(p.field('Name').value, 'My long new name');
});

test('a new pattern is added to the unit it was opened on; a code in use is refused', async () => {
  const p = await page();
  await p.click([...p.by('Unit Business School').querySelectorAll('button')].find((b) => b.textContent.includes('Add an exam pattern')));
  const form = p.by('New exam pattern');
  await p.fill(p.field('Name'), 'BBA'); await p.fill(p.field('Code'), 'BRACU-CSE');
  await p.fill(p.by('Subject in row 1'), 'english'); await p.fill(p.by('Questions in English'), '40');
  await p.submit(form); await p.settle();
  assert.match(p.text(), /bracu-cse is already used/);
  await p.fill(p.field('Code'), 'bracu-bba-2');
  await p.submit(form); await p.settle();
  const { path, body } = p.sent[0];
  assert.deepEqual([path, body.unitCode, body.sections, body.questionTypes], ['blueprints/bracu-bba-2', 'BBS', [{ subjectCode: 'english', count: 40 }], [{ type: 'mcq', count: 40 }]]);
});

test('patterns for all universities have their own place and are saved without a university', async () => {
  const p = await page();
  await p.click(p.button('For all universities'));
  await p.click(p.by('Edit pattern Daily exam'));
  await p.submit(p.by('Edit Daily exam')); await p.settle();
  assert.equal(p.sent[0].path, 'blueprints/daily');
  assert.equal('institutionCode' in p.sent[0].body, false);
});

test('admission dates: an existing one can be changed, and deleting asks first', async () => {
  const cycle = { label: 'Spring 2027', semester: 'Spring 2027', applicationsOpen: '2026-11-01', applicationsClose: '2027-01-05', examDate: '2027-01-14', applicationFeePaisa: 150000, sourceUrl: 'https://www.bracu.ac.bd/a',
    requirements: { minSscGpa: 3.5, onlyFor: 'x' }, questionTypes: [{ type: 'mcq', count: 45, marks: 90 }] };
  const p = await page({ institutions: [uni({ cycles: [cycle] })] });
  assert.match(p.by('Admission dates').textContent, /Applications 1 Nov 2026 to 5 Jan 2027 · Exam 14 Jan 2027.*Mcq: 45 questions, 90 marks/);
  await p.click(p.by('Edit Spring 2027'));
  await p.fill(p.field('Exam date'), '2027-01-21');
  await p.submit(p.host.querySelector('form')); await p.settle();
  assert.deepEqual([p.sent[0].path, p.sent[0].body.examDate, p.sent[0].body.requirements, p.sent[0].body.applicationFeePaisa], ['catalog/institutions/BRACU/cycles', '2027-01-21', { onlyFor: 'x', minSscGpa: 3.5 }, 150000]);
  await p.click(p.by('Delete Spring 2027'));
  assert.match(p.host.querySelector('[role="dialog"]').textContent, /Delete “Spring 2027”\?/);
});

test('the numbers: marks come from the section, else from the whole paper, else they are unknown', () => {
  const own = pattern({ sections: [{ subjectCode: 'english', count: 30, marks: 45 }, { subjectCode: 'physics', count: 15, marks: 15 }], question_types: [] });
  assert.deepEqual([factsOf(own).marks, factsOf(own).rows.map((r) => r.marksEach)], [60, [1.5, 1]]);
  const none = pattern({ question_types: [], requirements: {} });
  assert.deepEqual([factsOf(none).marks, factsOf(none).rules], [null, ['Time not set', 'Negative marks not stated']]);
  assert.deepEqual(payloadOf(draftOf(none), 'BRACU').sections, [{ subjectCode: 'english', count: 30 }, { subjectCode: 'physics', count: 15 }], 'unknown marks stay unknown');
  const d = draftOf(own);
  assert.deepEqual(totalsOf(d), { mcq: { questions: 45, marks: 60 }, questions: 45, marks: 60 });
  assert.match(problemOf({ ...d, rows: [d.rows[0], d.rows[0]] }), /once/);
  assert.match(problemOf({ ...d, minutes: 'an hour' }), /minutes/);
  assert.equal(problemOf(d), null);
});

test('saving a pattern nobody changed sends back exactly what was saved', () => {
  const b = pattern({ requirements: { durationMinutes: 62.5, negativeMark: 0.333 }, question_types: [{ type: 'mcq', count: 30, marks: 100.333, notes: 'four options' }, { type: 'essay', count: 1, notes: 'in English' }],
    sections: [{ subjectCode: 'english', count: 30, marks: 100.333 }] });
  const sent = payloadOf(draftOf(b), 'BRACU');
  assert.deepEqual([sent.sections, sent.questionTypes, sent.requirements], [b.sections, b.question_types, b.requirements], 'no rounding, no lost notes, no calculator rule nobody stated');
  assert.equal(factsOf(b).marks, null, 'the marks of the essay are not known, so neither is the total');
  assert.deepEqual([totalsOf(draftOf(b)).marks, totalsOf(draftOf(b)).mcq.marks], [null, 100.333]);
  const same = draftOf(b); same.rows[0].marksEach = '3.340'; assert.equal(payloadOf(same, 'BRACU').sections[0].marks, 100.333, 'the same number typed again');
  same.rows[0].marksEach = '3'; assert.equal(payloadOf(same, 'BRACU').sections[0].marks, 90);
  // 100 marks for 30 questions, and no marks per section: a third of 100 is only for the screen
  const thirds = pattern({ question_types: [{ type: 'mcq', count: 30, marks: 100 }], sections: ['english', 'physics', 'biology'].map((subjectCode) => ({ subjectCode, count: 10, marks: null })) });
  const kept = payloadOf(draftOf(thirds), 'BRACU'); assert.equal(kept.questionTypes[0].marks, 100); assert.deepEqual(kept.sections.map((s) => 'marks' in s), [false, false, false]);
});

test('sections without marks share what the others leave, and the total is the sum of the rows', () => {
  const mixed = pattern({ question_types: [{ type: 'mcq', count: 50, marks: 100 }], sections: [{ subjectCode: 'english', count: 30, marks: 30 }, { subjectCode: 'physics', count: 20, marks: null }] });
  assert.deepEqual([factsOf(mixed).rows.map((r) => r.marks), factsOf(mixed).marks], [[30, 70], 100]);
  const d = { ...draftOf(mixed), rows: ['english', 'physics'].map((subjectCode) => ({ subjectCode, count: '1', marksEach: '0.335' })) };
  const sent = payloadOf(d, 'BRACU'); assert.equal(sent.questionTypes[0].marks, sent.sections[0].marks + sent.sections[1].marks);
});

test('a number that is no number is refused, never dropped', async () => {
  const d = draftOf(pattern()); const part = (over) => problemOf({ ...d, parts: [{ type: 'Essay', count: '1', marks: '', ...over }] });
  assert.equal(part({}), null); assert.match(part({ count: 'two' }), /Essay: the number of questions/); assert.match(part({ marks: 'ten' }), /Essay: the marks/);
  const cycle = { label: 'Spring 2027', semester: null, applicationsOpen: null, applicationsClose: null, examDate: null, applicationFeePaisa: 0, sourceUrl: 'https://www.bracu.ac.bd/a', requirements: {}, questionTypes: [{ type: 'mcq', count: 45, notes: 'x' }, { type: 'essay', count: 1 }] };
  const p = await page({ institutions: [uni({ cycles: [cycle] })] }); await p.click(p.by('Edit Spring 2027')); const form = () => p.host.querySelector('form');
  assert.equal(p.field('Fee in taka').value, '0', 'free is not the same as unknown');
  await p.fill(p.by('Questions in part 2'), 'one'); await p.submit(form()); await p.settle(); assert.match(p.text(), /essay: the number of questions/); assert.equal(p.sent.length, 0);
  await p.fill(p.by('Questions in part 2'), '2'); await p.fill(p.field('Fee in taka'), 'Infinity'); await p.submit(form()); await p.settle(); assert.match(p.text(), /must be numbers/);
  await p.fill(p.field('Fee in taka'), '0'); await p.submit(form()); await p.settle();
  assert.deepEqual([p.sent[0].body.applicationFeePaisa, p.sent[0].body.questionTypes], [0, [{ type: 'mcq', count: 45, notes: 'x' }, { type: 'essay', count: 2 }]]);
});

test('patterns for all universities can be reached before there is a university', async () => {
  const p = await page({ institutions: [] }); await p.click(p.button('For all universities')); assert.ok(p.by('Edit pattern Daily exam'));
});

test('saved, but the page could not be read again: after a reload the same form can save once more', async () => {
  const over = {}; const p = await page(over); const { items } = { items: [pattern()] }; const real = globalThis.fetch; let down = false;
  globalThis.fetch = async (input, init) => (down && !init?.method ? new Response('{}', { status: 500 }) : !init?.method && String(input).includes('/blueprints') ? answer({ items: [...items, ...p.sent.map((s) => pattern({ code: s.path.split('/')[1], name: s.body.name, unit_code: 'BBS' }))] }) : real(input, init));
  await p.click([...p.by('Unit Business School').querySelectorAll('button')].find((b) => b.textContent.includes('Add an exam pattern')));
  await p.fill(p.field('Name'), 'BBA'); await p.fill(p.field('Code'), 'bracu-bba-2'); await p.fill(p.by('Subject in row 1'), 'english'); await p.fill(p.by('Questions in English'), '40');
  down = true; await p.submit(p.by('New exam pattern')); await p.settle(); assert.match(p.text(), /It is saved, but the page could not show/); assert.ok(p.button('For all universities'), 'the old list can still be used');
  down = false; await p.click(p.button('Reload')); await p.fill(p.field('Name'), 'BBA 2'); await p.submit(p.by('New exam pattern')); await p.settle();
  assert.doesNotMatch(p.text(), /already used/); assert.deepEqual(p.sent.map((s) => s.body.name), ['BBA', 'BBA 2']);
});

test('only the form that was saved may use its code again, and another save in between does not take that away', async () => {
  const p = await page(); const real = globalThis.fetch; let down = false; const saved = () => p.sent.filter((s) => s.path.startsWith('blueprints/')).map((s) => pattern({ code: s.path.split('/')[1], name: s.body.name, unit_code: 'BBS' }));
  globalThis.fetch = async (input, init) => (down && !init?.method ? new Response('{}', { status: 500 }) : !init?.method && String(input).includes('/blueprints') ? answer({ items: [pattern(), ...saved()] }) : real(input, init));
  const add = async (unit) => { await p.click([...p.by(unit).querySelectorAll('button')].find((b) => b.textContent.includes('Add an exam pattern'))); await p.fill(p.field('Name'), 'BBA'); await p.fill(p.field('Code'), 'bracu-bba-2'); await p.fill(p.by('Subject in row 1'), 'english'); await p.fill(p.by('Questions in English'), '40'); };
  await add('Unit Business School'); down = true; await p.submit(p.by('New exam pattern')); await p.settle();
  down = false; await p.click(p.button('Edit BRACU')); await p.submit(p.by('Edit BRACU')); await p.settle(); assert.match(p.text(), /Saved BRAC University/);
  await p.submit(p.by('New exam pattern')); await p.settle(); assert.equal(saved().length, 2, 'the same form saves again');
  await add('Unit Business School'); down = true; await p.fill(p.field('Code'), 'bracu-bba-3'); await p.submit(p.by('New exam pattern')); await p.settle(); down = false; await p.click(p.button('Reload'));
  await p.click([...p.by('New exam pattern').querySelectorAll('button')].find((b) => b.textContent === 'Cancel'));
  await add('Unit Business School'); await p.fill(p.field('Code'), 'bracu-bba-3'); await p.submit(p.by('New exam pattern')); await p.settle(); assert.match(p.text(), /already used/); assert.equal(saved().length, 3);
});
