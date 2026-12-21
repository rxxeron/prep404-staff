// Dec 2026: every person who signs in, staff included, asked for a complete profile with a picture.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { answer, mount } from './helpers/render.mjs';

process.env.NEXT_PUBLIC_API_URL = 'https://api.test';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
// the sign-in library's channel and refresh timer would keep the test run from ending
delete globalThis.BroadcastChannel;
after(async () => { await (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient().auth.stopAutoRefresh(); });
const signIn = (role, id = 'u1', email = 'mitu@example.com') => {
  const jwt = [{ alg: 'HS256' }, { sub: id, exp: 4102444800 }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.c2ln';
  localStorage.setItem('sb-example-auth-token', JSON.stringify({
    access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id, email, app_metadata: { prep404_staff_role: role }, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01' },
  }));
};
/** Another tab signs in as someone else. */
const switchTo = async (ui, id, email, role) => {
  signIn(role, id, email);
  const { auth } = (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient();
  await auth._notifyAllSubscribers('SIGNED_IN', JSON.parse(localStorage.getItem('sb-example-auth-token')), false);
  await ui.settle();
};
const empty = { displayName: null, email: null, phone: null, whatsapp: null, avatarUrl: null, university: null, subjects: [], dateOfBirth: null, studentId: null, address: null, missing: ['displayName', 'phone', 'avatarUrl'] };
const field = (ui, label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label))?.querySelector('input, textarea');
const { default: StaffHomePage } = await import('../src/app/page.tsx');

const at = '2026-12-01T00:00:00Z';
const teacher = (name, institution) => ({ role: 'teacher', status: 'approved', display_name: name, institution, subjects: [], languages: ['bn'], bio: null, applied_at: at, decided_at: at, decision_reason: null });
const tokenOf = (id) => { const s = JSON.parse(localStorage.getItem('sb-example-auth-token')); return s.user.id === id ? `Bearer ${s.access_token}` : null; };

/** `sent` collects every change; `hold` delays the save. */
async function open({ permissions = ['questions'], roles = [], details = empty, hold, holdTeacher, down = () => false } = {}) {
  signIn('question_setter');
  const sent = [];
  const ui = await mount(StaffHomePage, {}, async (url, init) => {
    const path = new URL(url, 'https://api.test').pathname;
    if (path === '/api/v2/staff/me') return answer({ userId: 'u1', isStaff: true, role: 'question_setter', isActive: true, sessionInSync: true, email: 'mitu@example.com', displayName: 'Mitu', permissions, customPermissions: null, hasCustomPermissions: false });
    if (path === '/api/v2/educators/me') return answer({ roles: init?.headers?.Authorization === tokenOf('u2') ? [teacher('Rafi Sir', 'CUET')] : roles });
    if (path === '/api/v2/me/details' && init?.method === 'PUT') { await hold; const b = JSON.parse(init.body); sent.push([path, b]); return answer({ ...empty, ...b, missing: ['avatarUrl'] }); }
    if (path === '/api/v2/me/details') return down() ? new Response('{"message":"service unavailable"}', { status: 503 }) : answer(details);
    if (path === '/api/v2/educators/me/teacher') { await holdTeacher; const b = JSON.parse(init.body); sent.push([path, b]); return answer({ display_name: b.displayName, institution: b.institution }); }
    return answer({ items: [], questions: [], subjects: [], blueprints: [], classes: [], institutions: [], total: 0 });
  });
  return { ui, sent, save: async () => { await ui.submit(ui.host.querySelector('form[aria-label="Your profile"]')); await ui.settle(); } };
}

test('a staff member opens and saves a complete profile, starting from their staff name', async () => {
  const { ui, sent, save } = await open();
  await ui.click(ui.button('Your profile'));
  assert.match(ui.text(), /Still to add: name, mobile number, picture\./);
  assert.equal(field(ui, 'Name').value, 'Mitu');
  for (const [l, v] of [['University', 'BUET'], ['Subjects', 'Physics, Math, '], ['Mobile', '01712345678'], ['WhatsApp', '01812345678'], ['Date of birth', '2001-02-03'], ['Student ID', '1905001'], ['Address', 'Dhaka']]) await ui.fill(field(ui, l), v);
  await save();
  assert.deepEqual(sent, [['/api/v2/me/details', { displayName: 'Mitu', email: 'mitu@example.com', university: 'BUET', subjects: ['Physics', 'Math'], phone: '01712345678', whatsapp: '01812345678', dateOfBirth: '2001-02-03', studentId: '1905001', address: 'Dhaka' }]]);
  assert.match(ui.text(), /Saved\./);
  await ui.click(ui.button('Question Setter Studio'));
  assert.equal(ui.host.querySelector('form[aria-label="Your profile"]'), null, 'the workspace is one click away');
});

test('an approved teacher keeps the same name and institution on their teacher record', async () => {
  const { ui, sent, save } = await open({ roles: [teacher('Mitu Miss', 'DU')] });
  await ui.click(ui.button('Your profile'));
  assert.deepEqual([field(ui, 'Name').value, field(ui, 'University').value], ['Mitu Miss', 'DU']);
  await ui.fill(field(ui, 'Name'), 'Mitu Rahman');
  await save();
  assert.deepEqual(sent[1], ['/api/v2/educators/me/teacher', { displayName: 'Mitu Rahman', institution: 'DU' }]);
});

test('staff with no modules granted still have a profile', async () => {
  const { ui } = await open({ permissions: [] });
  assert.match(ui.text(), /No Staff Modules Assigned Yet/);
  await ui.click(ui.button('Your profile'));
  assert.ok(field(ui, 'Mobile'));
  await ui.click(ui.button('Back'));
  assert.match(ui.text(), /No Staff Modules Assigned Yet/);
});

test('fields are locked while saving, so later typing is not lost', async () => {
  let release; const { ui, save } = await open({ hold: new Promise((r) => { release = r; }) });
  await ui.click(ui.button('Your profile'));
  await save();
  assert.ok(field(ui, 'Address').matches(':disabled'));
  release(); await ui.settle();
  assert.ok(!field(ui, 'Address').matches(':disabled'));
});

test('a refreshed sign-in does not wipe typed text', async () => {
  const { ProfileForm } = await import('../src/components/profile-form.tsx');
  const { createElement, useState } = await import('react');
  let refresh;
  const Page = () => { const [token, setToken] = useState('a'); refresh = () => setToken('b'); return createElement('div', null, createElement('button', { onClick: refresh }, 'refresh'), createElement(ProfileForm, { token, email: 'm@example.com', roleLabel: 'reviewer' })); };
  const ui = await mount(Page, {}, async () => answer(empty));
  await ui.fill(field(ui, 'Address'), 'Dhaka');
  await ui.click(ui.button('refresh'));
  assert.equal(field(ui, 'Address').value, 'Dhaka');
});

test('a profile that did not load shows the reason, not an empty form that would erase it', async () => {
  let down = true; const { ui } = await open({ down: () => down });
  await ui.click(ui.button('Your profile'));
  assert.equal(field(ui, 'Name'), undefined);
  assert.match(ui.host.querySelector('[role=alert]').textContent, /service unavailable/);
  down = false; await ui.click(ui.button('Try again'));
  assert.ok(field(ui, 'Name'));
});

test('only edited fields are sent, so a change made in another window is not undone', async () => {
  const { ui, sent, save } = await open({ details: { ...empty, displayName: 'Mitu', phone: '+8801712345678', subjects: ['Physics'] } });
  await ui.click(ui.button('Your profile'));
  await ui.fill(field(ui, 'Address'), 'Dhaka');
  await save();
  assert.deepEqual(sent[0][1], { address: 'Dhaka', email: 'mitu@example.com' });
});

test('when someone else signs in, they get their own profile, whatever the last person had saving', async () => {
  let release; const { ui, save } = await open({ roles: [teacher('Mitu Miss', 'DU')], holdTeacher: new Promise((r) => { release = r; }) });
  await ui.click(ui.button('Your profile'));
  await save();
  await switchTo(ui, 'u2', 'rafi@example.com', 'question_setter');
  assert.match(ui.host.querySelector('main').textContent, /rafi@example\.com/);
  assert.equal(field(ui, 'Name').value, 'Rafi Sir');
  release(); await ui.settle();
  await ui.click(ui.button('Question Setter Studio'));
  await ui.click(ui.button('Your profile'));
  assert.deepEqual([field(ui, 'Name').value, field(ui, 'University').value], ['Rafi Sir', 'CUET']);
});
