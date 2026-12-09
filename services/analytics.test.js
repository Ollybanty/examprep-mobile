import assert from 'node:assert/strict';
import test from 'node:test';
import { allNumbers, headlineStats, needsAttention, questionBars, statGroups } from './analytics.js';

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

test('stat groups follow the web dashboard', () => {
  const groups = statGroups(sample);
  assert.deepEqual(groups.map((g) => g.title), ['Users', 'Activity', 'Classes']);
  assert.equal(groups[0].items.find((i) => i.label === 'Admins').value, 26);
  assert.equal(groups[1].items.find((i) => i.label === 'Practices per active student').value, 1.05);
  assert.equal(groups[2].items.find((i) => i.label === 'New assignments').value, 68);
  assert.deepEqual(statGroups(null), []);
  const empty = statGroups({ north_star: { practice_sessions_per_active_student: null } });
  assert.equal(empty[1].items.find((i) => i.label === 'Practices per active student').value, '—');
});

test('question bars cover every status as a share of the bank', () => {
  const bars = questionBars(sample);
  assert.deepEqual(bars.map((b) => b.status), ['published', 'reviewed', 'draft', 'flagged']);
  assert.equal(bars[0].count, 1176);
  assert.equal(bars[0].percent, 96);
  assert.equal(bars[1].percent, 0);
  assert.equal(questionBars(null).every((b) => b.count === 0 && b.percent === 0), true);
});

test('needs attention links only the queues with work', () => {
  const items = needsAttention(sample);
  assert.deepEqual(items.map((i) => i.route), ['TeachersAdmin', 'ReportsAdmin', 'ExamManagement']);
  assert.equal(items[2].params.status, 'flagged');
  assert.equal(items[0].text, '16 teachers waiting for approval');
  const quiet = { users: { pending_teachers: 1 }, content: { open_reports: 0, questions_by_status: { flagged: 0 } } };
  assert.deepEqual(needsAttention(quiet).map((i) => i.text), ['1 teacher waiting for approval']);
  assert.deepEqual(needsAttention(null), []);
});
