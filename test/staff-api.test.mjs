import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSetterRole, formatBilingualStem } from '../src/lib/staff-api.ts';

test('extractSetterRole permits question_setter and editorial/admin roles only', () => {
  assert.equal(extractSetterRole(null), null);
  assert.equal(extractSetterRole({ user: { app_metadata: { prep404_staff_role: 'support' } } }), null);
  assert.equal(extractSetterRole({ user: { app_metadata: { prep404_staff_role: 'question_setter' } } }), 'question_setter');
  assert.equal(extractSetterRole({ user: { app_metadata: { prep404_staff_role: 'content_lead' } } }), 'content_lead');
});

test('formatBilingualStem cleanly combines Bangla and English without HTML markers', () => {
  assert.equal(formatBilingualStem('  প্রশ্ন  ', '  Question  '), 'প্রশ্ন\n\nQuestion');
  assert.equal(formatBilingualStem('  প্রশ্ন  ', ''), 'প্রশ্ন');
  assert.equal(formatBilingualStem('', '  Question  '), 'Question');
});
