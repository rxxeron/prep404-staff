import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { resolveStaffTabs } = await import('../src/lib/staff-portal-api.ts');
const { StaffLogin } = await import('../src/components/staff-login.tsx');
const { TeacherApplication } = await import('../src/components/teacher-application.tsx');

test('resolveStaffTabs follows access.staff when present and falls back to legacy when access is null', () => {
  // Explicit access.staff limits tabs strictly to chosen ones
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: true,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'analyst',
        permissions: ['classrooms', 'questions', 'stats'],
        access: { staff: ['setter', 'stats'] },
      },
      legacySetterRole: 'admin',
    }),
    ['setter', 'stats'],
  );

  // Explicit access with no staff portal grants no staff tabs
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: true,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'analyst',
        permissions: ['stats'],
        access: { admin: ['overview'] },
      },
    }),
    [],
  );

  // Super admin always gets all staff tabs
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'super_admin',
        permissions: [],
        access: null,
      },
    }),
    ['classes', 'setter', 'curriculum', 'blueprints', 'questionSets', 'exams', 'cohorts', 'stats'],
  );

  // Legacy role-based (access: null) keeps previous module-based behaviour
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'question_setter',
        permissions: ['questions'],
        access: null,
      },
    }),
    ['setter', 'curriculum', 'questionSets'],
  );
});

test('StaffLogin is sign-in only with no Create account option', async () => {
  const view = await mount(StaffLogin, { onSignedIn: async () => {} }, () => answer({}));
  assert.doesNotMatch(view.text(), /create an account|create faculty account|sign up/i);
  assert.match(view.text(), /sign in/i);
});

test('TeacherApplication shows Ask your admin for access instead of an application form', async () => {
  const view = await mount(
    TeacherApplication,
    {
      token: 'tok',
      email: 'teacher@prep404.app',
      record: null,
      onUpdated: async () => {},
      onSignOut: async () => {},
    },
    () => answer({}),
  );
  assert.equal(view.host.querySelectorAll('form').length, 0);
  assert.match(view.text(), /ask your admin|admin for access/i);
  assert.doesNotMatch(view.text(), /submit faculty application/i);
});
