import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveStaffTabs, validateUniversityCycleSourceUrl } from '../src/lib/staff-portal-api.ts';

test('resolveStaffTabs maps admin-granted module permissions dynamically', () => {
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'content_lead',
        permissions: ['blueprints', 'exams', 'stats'],
      },
      legacySetterRole: null,
    }),
    ['blueprints', 'questionSets', 'exams', 'stats'],
  );

  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: true,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'question_setter',
        permissions: ['questions', 'blueprints'],
      },
      legacySetterRole: 'question_setter',
    }),
    ['classes', 'setter', 'curriculum', 'blueprints', 'questionSets'],
  );

  // Staff with revoked permissions loses tabs even if legacy JWT metadata exists
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'question_setter',
        permissions: ['stats'],
      },
      legacySetterRole: 'question_setter',
    }),
    ['stats'],
  );

  // Staff with billing + blueprints permissions gets both tabs cleanly
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: true,
        role: 'support',
        permissions: ['blueprints', 'billing'],
      },
      legacySetterRole: null,
    }),
    ['blueprints', 'cohorts'],
  );

  // Inactive staff falls back to teacher status only
  assert.deepEqual(
    resolveStaffTabs({
      isApprovedTeacher: false,
      staffAccess: {
        isStaff: true,
        isActive: false,
        role: 'content_lead',
        permissions: ['blueprints', 'exams'],
      },
      legacySetterRole: null,
    }),
    [],
  );
});

test('validateUniversityCycleSourceUrl permits official .edu, .edu.bd, and .ac.bd URLs only', () => {
  assert.equal(validateUniversityCycleSourceUrl('https://admissions.northsouth.edu/undergraduate'), true);
  assert.equal(validateUniversityCycleSourceUrl('https://www.buet.ac.bd/ug-admission'), true);
  assert.equal(validateUniversityCycleSourceUrl('https://admission.bracu.edu.bd/'), true);
  assert.equal(validateUniversityCycleSourceUrl('http://www.northsouth.edu'), false);
  assert.equal(validateUniversityCycleSourceUrl('https://example.com/fake'), false);
});
