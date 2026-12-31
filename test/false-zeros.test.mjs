import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const load = (file) => import(`../src/components/${file}.tsx`);
const UNKNOWN = /Couldn’t load/;
const token = 'test-token';
const nothing = {
  items: [], exams: [], classes: [], subjects: [], categories: [], institutions: [], topics: [], summary: [],
  batches: [], plans: [], cohorts: [], members: [], questions: [], emptyTopics: 0,
};

const screens = [
  ['question-sets-tab', 'QuestionSetsTab', /No model tests or past papers yet/],
  ['university-blueprints-tab', 'UniversityBlueprintsTab', /No universities match/],
  ['exam-scheduler-tab', 'ExamSchedulerTab', /No exams scheduled yet/],
  ['curriculum-tab', 'CurriculumTab', /No subjects yet/],
  ['cohorts-plans-tab', 'CohortsPlansTab', /No cohorts created yet/],
  ['teacher-classes-tab', 'TeacherClassesTab', /No classes yet/],
  ['platform-stats-tab', 'PlatformStatsTab', /No learner target metrics returned/],
];

for (const [file, name, claim] of screens) {
  test(`${name}: a refused request is not shown as an empty list`, async () => {
    const ui = await mount((await load(file))[name], { token }, refused);
    assert.doesNotMatch(ui.text(), claim);
    assert.match(ui.text(), UNKNOWN);
    await ui.unmount();
  });
  test(`${name}: a real empty answer still says so`, async () => {
    const ui = await mount((await load(file))[name], { token }, () => answer(nothing));
    assert.match(ui.text(), claim);
    assert.doesNotMatch(ui.text(), UNKNOWN);
    await ui.unmount();
  });
}

test('Classes and the setter studio show dashes, not 0, for unknown counts', async () => {
  const classes = await mount((await load('teacher-classes-tab')).TeacherClassesTab, { token }, refused);
  assert.match(classes.text(), /Active students—/);
  assert.match(classes.text(), /Your classes \(—\)/);
  await classes.unmount();
  const setter = await mount((await load('question-setter-tab')).QuestionSetterTab, { token }, refused);
  assert.match(setter.text(), /Recent Submissions \(—\)/);
  await setter.unmount();
});

test('Platform stats names the part that failed when the others loaded', async () => {
  const ui = await mount((await load('platform-stats-tab')).PlatformStatsTab, { token },
    (url) => (/target/.test(url) ? refused() : answer(nothing)));
  assert.match(ui.text(), /Unable to load university targets\./);
  await ui.unmount();
});

test('Platform stats keeps its sections, with dashes, when nothing loads', async () => {
  const ui = await mount((await load('platform-stats-tab')).PlatformStatsTab, { token }, refused);
  assert.match(ui.text(), /Registered learners—/);
  assert.match(ui.text(), /Live approved MCQs—/);
  assert.match(ui.text(), /Couldn’t load topic coverage/);
  await ui.unmount();
});

for (const [file, name, button, claim] of [
  ['platform-stats-tab', 'PlatformStatsTab', 'Refresh', /No learner target metrics returned/],
  ['university-blueprints-tab', 'UniversityBlueprintsTab', 'Re', /No universities match/],
  ['exam-scheduler-tab', 'ExamSchedulerTab', 'Refresh Exams', /No exams scheduled yet/],
  ['cohorts-plans-tab', 'CohortsPlansTab', 'Reload', /No cohorts created yet/],
]) {
  test(`${name}: an empty list whose refresh fails no longer claims to be empty`, async () => {
    const ui = await mount((await load(file))[name], { token }, () => answer(nothing));
    assert.match(ui.text(), claim);
    ui.setApi(refused);
    await ui.click(ui.button(button));
    assert.doesNotMatch(ui.text(), claim);
    assert.match(ui.text(), UNKNOWN);
    await ui.unmount();
  });
}

test('Cohorts: members that loaded empty are not called a failure when the cohort list failed', async () => {
  const ui = await mount((await load('cohorts-plans-tab')).CohortsPlansTab, { token }, (url, init) =>
    /members/.test(url) || (init?.method ?? 'GET') !== 'GET' ? answer(nothing) : refused());
  const code = ui.host.querySelector('input[placeholder="eng-2027-alpha"]');
  await ui.fill(code, 'eng-a');
  await ui.submit(code.form);
  await ui.settle();
  await ui.click(ui.button('Save cohort')); // the list did not load, so the screen asks before saving
  assert.match(ui.text(), /No members assigned to this cohort yet/);
  await ui.unmount();
});

test('Question sets: a save that finishes after a filter change reloads the new filter', async () => {
  let finishSave;
  const asked = [];
  const ui = await mount((await load('question-sets-tab')).QuestionSetsTab, { token }, (url, init) => {
    if (init?.method === 'POST') return new Promise((done) => { finishSave = () => done(answer({ id: 'p1' })); });
    if (/question-sets/.test(url)) asked.push(url);
    return answer(nothing);
  });
  await ui.click([...ui.host.querySelectorAll('button')].find((b) => /passage/i.test(b.textContent)));
  await ui.submit([...ui.host.querySelectorAll('form')].find((f) => /passage/i.test(f.textContent)));
  await ui.fill(ui.host.querySelector('[aria-label="Institution code"]'), 'DU');
  await ui.settle();
  finishSave();
  await ui.settle();
  assert.match(asked.at(-1), /institution=DU/);
  await ui.unmount();
});
