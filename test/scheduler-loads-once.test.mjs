// 23 Dec, live: the exam scheduler took 11 seconds to open. Picking the first blueprint after loading started the whole
// load again, and so did choosing another blueprint in the form.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const blueprint = (code) => ({ code, name: `Paper ${code}`, sections: [{ subjectCode: 'physics', count: 10 }], is_active: true });

test('the exam scheduler loads its lists once, also after another blueprint is chosen', async () => {
  const calls = [];
  const { ExamSchedulerTab } = await import('../src/components/exam-scheduler-tab.tsx');
  const ui = await mount(ExamSchedulerTab, { token: 'test-token' }, (path) => {
    calls.push(new URL(path, 'http://localhost').pathname);
    return answer({ exams: [], categories: [], institutions: [], topics: [], items: [blueprint('a'), blueprint('b')] });
  });
  const loads = () => calls.filter((path) => path.endsWith('/management/blueprints')).length;
  assert.equal(loads(), 1);
  await ui.click(ui.button('From Blueprint'));
  const select = [...ui.host.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'b'));
  assert.equal(select.value, 'a', 'the first blueprint is chosen for you');
  await ui.fill(select, 'b');
  await ui.settle();
  assert.equal(select.value, 'b');
  assert.equal(loads(), 1);
  await ui.unmount();
});
