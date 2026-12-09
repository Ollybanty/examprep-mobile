import assert from 'node:assert/strict';
import test from 'node:test';
import { needsStudentOnboarding } from './authGate.js';

const subjects = (count) => Array.from({ length: count }, (_, i) => `s${i}`);

test('unfinished student is sent to setup', () => {
  assert.equal(
    needsStudentOnboarding({ role: 'student', onboarding_complete: false }),
    true,
  );
  assert.equal(
    needsStudentOnboarding({ role: 'student', target_exam: 'exam-1', selected_subjects: subjects(3) }),
    true,
  );
});

test('finished student and other roles are not sent to setup', () => {
  assert.equal(
    needsStudentOnboarding({
      role: 'student',
      onboarding_complete: true,
      target_exam: 'exam-1',
      selected_subjects: subjects(4),
    }),
    false,
  );
  assert.equal(
    needsStudentOnboarding({ role: 'student', target_exam: 'exam-1', selected_subjects: subjects(6) }),
    false,
  );
  assert.equal(needsStudentOnboarding({ role: 'teacher' }), false);
});
