// Console redesign review of the 20 Dec 2026 QA report: a stat card that did not load must say so, never look like 0.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const load = (file) => import(`../src/components/${file}.tsx`);
const token = 'test-token';
const notLoaded = (ui) => ui.host.querySelectorAll('[aria-label="Not loaded"]').length;

test('Platform stats: cards that did not load say so on the card', async () => {
  const { PlatformStatsTab } = await load('platform-stats-tab');
  const ui = await mount(PlatformStatsTab, { token }, refused);
  assert.equal(notLoaded(ui), 11, 'all six learner cards and five question bank cards');
  assert.equal((ui.text().match(/Couldn’t load\. This is not a 0\./g) || []).length, 11);
  await ui.unmount();
});

test('Platform stats: one failed section does not mark the other as failed', async () => {
  const { PlatformStatsTab } = await load('platform-stats-tab');
  const ui = await mount(PlatformStatsTab, { token }, (url) =>
    /content-stats/.test(url) ? answer({ live_questions: 0, total_questions: 0, in_review: 0, active_exams: 0, draft_exams: 0, subjects: [] }) : refused());
  assert.equal(notLoaded(ui), 6);
  assert.match(ui.text(), /Live approved MCQs0Ready for exams/, 'a real 0 still shows as 0');
  await ui.unmount();
});

test('Teacher classes: the counts say they did not load', async () => {
  const { TeacherClassesTab } = await load('teacher-classes-tab');
  const ui = await mount(TeacherClassesTab, { token }, refused);
  assert.equal(notLoaded(ui), 3);
  assert.match(ui.text(), /Active classes—Couldn’t load\. This is not a 0\./);
  await ui.unmount();
});

test('a figure never reported is not called a last loaded figure after a failed refresh', async () => {
  const { StatTile } = await load('console-ui/stat-tile');
  const ui = await mount(StatTile, { label: 'Suspended', value: null, sub: 'Flagged accounts', state: 'stale' }, refused);
  assert.doesNotMatch(ui.text(), /Last loaded figure/);
  assert.match(ui.text(), /Not reported; refresh failed/);
  await ui.unmount();
});
