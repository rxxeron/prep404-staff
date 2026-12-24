// Staff arrange the milestones of an exam. The server proposes them; learners get only what somebody approved.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';
const { MilestoneMap } = await import('../src/components/blueprints/milestone-map.tsx');
const { mapProblem, moveTopic } = await import('../src/lib/milestones.ts');
const tree = { tree: [{ name: 'Physics', chapters: [{ name: 'Motion', topics: [{ id: 1, name: 'Speed' }, { id: 2, name: 'Force' }] }, { name: 'Waves', topics: [{ id: 3, name: 'Sound' }] }] }] };
const milestones = [{ id: '1-1', title: { en: 'Physics: Motion', bn: 'গতি' }, topicIds: [1, 2] }, { id: '1-2', title: { en: 'Physics: Waves', bn: 'তরঙ্গ' }, topicIds: [3] }];
async function open(over = {}, refuse = {}) {
  const sent = []; const ui = await mount(MilestoneMap, { token: 't', code: 'bracu-cse', name: 'BRACU Engineering' }, (url, init) => {
    if (url.includes('/curriculum/')) return answer(tree);
    if (init?.method) { sent.push({ path: new URL(url).pathname.split('milestone-maps/')[1], body: JSON.parse(init.body) }); if (refuse.now) return new Response(JSON.stringify({ message: refuse.now }), { status: 409 }); return answer(init.method === 'PUT' ? { version: 1 } : { approvedVersion: 1 }); }
    return answer({ blueprintCode: 'bracu-cse', version: 0, approvedVersion: null, draft: true, milestones, ...over });
  });
  await ui.click(ui.button('Milestones')); return { ...ui, sent, by: (l) => ui.host.querySelector(`[aria-label="${l}"]`), exact: (l) => [...ui.host.querySelectorAll('button')].filter((b) => b.textContent === l).at(-1) };
}
test('a proposal is arranged, saved, and only then approved', async () => {
  const p = await open(); assert.match(p.text(), /Not approved yet.*This is a proposal/); assert.match(p.text(), /Speed/); assert.equal(p.exact('Approve for learners'), undefined);
  await p.fill(p.by('Milestone of Force'), '1-2'); await p.click(p.exact('Save'));
  assert.deepEqual([p.sent[0].path, p.sent[0].body.version, p.sent[0].body.milestones.map((m) => m.topicIds)], ['bracu-cse', 0, [[1], [3, 2]]]);
  await p.click(p.exact('Approve for learners')); assert.equal(p.sent.length, 1, 'it asks first'); await p.click(p.exact('Approve'));
  assert.deepEqual(p.sent[1], { path: 'bracu-cse/approve', body: { version: 1 } }); assert.match(p.text(), /Learners have this/); assert.equal(p.exact('Approve for learners').disabled, true);
});
test('a change after approval has to be saved and approved again', async () => {
  const p = await open({ version: 1, approvedVersion: 1, draft: false }); assert.match(p.text(), /Learners have this/);
  await p.fill(p.by('Milestone of Sound'), ''); assert.match(p.text(), /Changed since it was approved.*In no milestone \(1\)/); assert.equal(p.exact('Approve for learners').disabled, true);
  await p.click(p.exact('Save')); assert.match(p.text(), /“Physics: Waves” has no topic/); assert.equal(p.sent.length, 0);
});
test('somebody else was faster: it says so and keeps what was arranged', async () => {
  const refuse = { now: 'somebody else saved this map in the meantime: load it again' }; const p = await open({}, refuse); await p.fill(p.by('Milestone of Force'), '1-2'); await p.click(p.exact('Save'));
  assert.match(p.text(), /somebody else saved this map/); assert.equal(p.by('Milestone of Force').value, '1-2');
});
test('the rules', () => {
  assert.equal(mapProblem(milestones), null); assert.match(mapProblem([{ ...milestones[0], title: { en: 'A name', bn: '' } }]), /English and in Bangla/); assert.deepEqual(moveTopic(milestones, 1, '').map((m) => m.topicIds), [[2], [3]]);
});
