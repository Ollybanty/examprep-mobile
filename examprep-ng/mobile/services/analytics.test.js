import assert from 'node:assert/strict';
import test from 'node:test';
import { allNumbers, headlineStats } from './analytics.js';

// Same shape GET /admin/analytics returns
const sample = {
  period: { days: 7, from: '2026-12-02T00:00:00.000Z', to: '2026-12-09T00:00:00.000Z' },
  north_star: { practice_sessions_per_active_student: 1.05 },
  users: { by_role: { student: 284, teacher: 98, admin: 26 }, pending_teachers: 16, new_in_period: 408 },
  activity: { active_students: 76, practice_sessions_completed: 80, cbt_mocks_completed: 169, questions_answered: 234 },
  content: { questions_by_status: { draft: 20, reviewed: 0, published: 1176, flagged: 34 }, open_reports: 35 },
  classes: { active_classes: 51, assignments_created_in_period: 68 },
};

test('headline numbers come from the nested groups', () => {
  assert.deepEqual(headlineStats(sample), { students: 284, teachers: 98, questions: 1230, openReports: 35, sessions: 249, days: 7 });
});

test('missing data gives no numbers instead of crashing', () => {
  assert.deepEqual(headlineStats(null), {});
  assert.equal(headlineStats({}).students, undefined);
  assert.equal(headlineStats({}).sessions, undefined);
});

test('every number is listed with a readable label', () => {
  const rows = allNumbers(sample);
  assert.ok(rows.some(([label, value]) => label === 'users by role student' && value === 284));
  assert.ok(rows.some(([label, value]) => label === 'content open reports' && value === 35));
  assert.ok(!rows.some(([label]) => label.includes('from')));
});
