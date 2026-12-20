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
