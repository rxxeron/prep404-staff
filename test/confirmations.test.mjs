// Actions that cannot be undone ask first, a code in use is not replaced silently, and exams show their real question count.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const token = 'test-token';
const load = (file) => import(`../src/components/${file}.tsx`);
const dialog = (ui) => ui.host.querySelector('[role="dialog"]');
const inDialog = (ui, label) => [...dialog(ui).querySelectorAll('button')].find((b) => b.textContent.includes(label));

test('archiving a class, cancelling work and replacing the join code ask first', async () => {
  const { TeacherClassesTab } = await load('teacher-classes-tab');
  const posts = [];
  const cls = { id: 'c-1', name: 'Physics batch', joinCode: 'ABCD2345', join_code: 'ABCD2345', isArchived: false, is_archived: false, students: 2, open_assignments: 1 };
  const ui = await mount(TeacherClassesTab, { token }, (url, init) => {
    const path = new URL(url, 'http://x').pathname;
    if (init?.method === 'POST') { posts.push(path); return answer({ joinCode: 'NEWCODE1', archived: true, cancelled: true }); }
    if (path.endsWith('/classes/c-1')) return answer({ class: cls, students: [], assignments: [{ id: 'a-1', title: 'Vectors drill', kind: 'topic_practice', cancelled_at: null }] });
    return answer({ classes: [cls], exams: [], subjects: [], chapters: [] });
  });
  const row = [...ui.host.querySelectorAll('li')].find((li) => li.textContent.includes('Vectors drill'));
  for (const [open, confirm, asks] of [
    [ui.button('New Code'), 'Make new code', /ABCD2345 stops working/],
    [ui.button('Archive'), 'Archive class', /Archive Physics batch\?/],
    [[...row.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Cancel'), 'Cancel assignment', /Cancel “Vectors drill”\?/],
  ]) {
    const before = posts.length;
    open.focus();
    await ui.click(open);
    assert.match(dialog(ui).textContent, asks);
    const { document, KeyboardEvent } = ui.host.ownerDocument.defaultView;
    assert.equal(document.activeElement, inDialog(ui, 'Go back'), 'starts on the safe button');
    inDialog(ui, confirm).focus();
    inDialog(ui, confirm).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    assert.equal(document.activeElement, inDialog(ui, 'Go back'), 'Tab stays inside');
    await ui.click(inDialog(ui, 'Go back'));
    assert.equal(document.activeElement, open, 'focus returns');
    assert.equal(posts.length, before);
    await ui.click(open);
    await ui.click(inDialog(ui, confirm));
    assert.equal(posts.length, before + 1);
    assert.equal(dialog(ui), null);
  }
});

test('a plan code already in use is replaced only after a warning that shows both prices', async () => {
  const { CohortsPlansTab } = await load('cohorts-plans-tab');
  const writes = [];
  const plan = { code: 'eng_sprint', name: 'Engineering Sprint', price_paisa: 99000, period_days: 30, features: [], batch_code: null, is_active: true };
  const cohort = { code: 'eng-a', name: 'Engineering A', features: [], effective_features: [] };
  const member = { user_id: 'u-1234567890', cohort_code: 'eng-a', status: 'active', source: 'staff_assign', benefit_ends_at: '2027-01-01T00:00:00Z', features: [] };
  const ui = await mount(CohortsPlansTab, { token }, (url, init) => {
    if (init?.method && init.method !== 'GET') { writes.push(new URL(url, 'http://x').pathname); return answer({ revoked: true }); }
    if (/members/.test(url)) return answer({ members: [member] });
    return answer({ batches: [], plans: [plan], cohorts: [cohort] });
  });
  const code = ui.host.querySelector('input[placeholder*="eng_sprint_27"]');
  const form = code.closest('form');
  const save = async () => { await ui.submit(form); await ui.settle(); };
  await ui.fill(code, 'ENG SPRINT');
  await save();
  assert.match(dialog(ui).textContent, /Replace the plan “Engineering Sprint”\?.*from ৳990 to ৳/);
  assert.equal(writes.length, 0);
  await ui.click(inDialog(ui, 'Cancel'));
  assert.equal(writes.length, 0);
  await ui.fill(code, 'brand_new');
  await save();
  assert.equal(dialog(ui), null);
  assert.equal(writes.length, 1);
  await ui.click(ui.button('Edit'));
  await save();
  assert.equal(writes.length, 2, 'a plan opened with Edit saves without a question');

  await ui.click(ui.button('Revoke'));
  assert.match(dialog(ui).textContent, /Remove this student’s benefits/);
  assert.equal(writes.length, 2);
  await ui.click(inDialog(ui, 'Remove benefits'));
  assert.equal(writes.length, 3);
  assert.match(writes[2], /revoke$/);
});

test('the question count uses the field the server sends', () => {
  const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  assert.match(source('components/exam-scheduler-tab.tsx'), /ex\.question_count \?\? '—'/);
  assert.doesNotMatch(source('lib/staff-portal-api.ts'), /item_count/);
});
