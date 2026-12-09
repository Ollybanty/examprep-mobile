import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clockText,
  examTileText,
  fitSubjectsToExam,
  mockUsageText,
  nextStepOf,
  pomodoroLeftMs,
  practiceUsageText,
  sessionSummary,
  subjectRuleFor,
  trendOf,
} from './studentStats.js';

const subjects = [
  { _id: 'e', name: 'English Language', code: 'english' },
  { _id: 'm', name: 'Mathematics', code: 'maths' },
  { _id: 'p', name: 'Physics', code: 'physics' },
];

test('subject rules follow the exam code', () => {
  assert.deepEqual(subjectRuleFor({ code: 'JAMB' }).max, 4);
  assert.equal(subjectRuleFor({ code: 'JAMB' }).needsEnglish, true);
  assert.equal(subjectRuleFor({ code: 'WAEC' }).max, 6);
  assert.equal(subjectRuleFor({ code: 'WAEC' }).needsEnglish, false);
});

test('fitSubjectsToExam adds English first for JAMB and drops subjects not offered', () => {
  assert.deepEqual(fitSubjectsToExam(['m', 'x'], subjects, { code: 'JAMB' }), ['e', 'm']);
  assert.deepEqual(fitSubjectsToExam(['m', 'x'], subjects, { code: 'WAEC' }), ['m']);
});

test('exam tile text', () => {
  assert.equal(examTileText({ cbt_question_count: 180, cbt_duration_minutes: 120 }), '180 question mock, 120 minutes');
  assert.equal(examTileText({}), '');
});

const sessions = [
  { _id: '4', mode: 'practice', status: 'in_progress', percentage: null },
  { _id: '3', mode: 'cbt', status: 'submitted', percentage: 40 },
  { _id: '2', mode: 'practice', status: 'submitted', percentage: 80 },
  { _id: '1', mode: 'practice', status: 'submitted', percentage: 60 },
];

test('sessionSummary skips running sessions', () => {
  const s = sessionSummary(sessions);
  assert.equal(s.finished, 3);
  assert.equal(s.average, 60);
  assert.equal(s.best, 80);
  assert.equal(s.mockAverage, 40);
  assert.equal(s.practiceCount, 2);
  assert.equal(s.mockCount, 1);
});

test('trendOf is oldest first and filters by mode', () => {
  assert.deepEqual(trendOf(sessions).map((p) => p.id), ['1', '2', '3']);
  assert.deepEqual(trendOf(sessions, 'cbt').map((p) => p.id), ['3']);
  assert.deepEqual(trendOf(sessions, 'practice', 1).map((p) => p.id), ['2']);
});

test('nextStepOf picks weak topic, then first practice, then a mock', () => {
  const weak = { recommended_topics: [{ topic: { _id: 't', name: 'Algebra' }, subject: { _id: 'm', name: 'Mathematics' }, weighted_accuracy: 42.4 }] };
  assert.equal(nextStepOf(weak, []).kind, 'weak');
  assert.equal(nextStepOf({}, []).kind, 'first');
  assert.equal(nextStepOf({}, sessions).kind, 'mock');
});

test('usage texts', () => {
  assert.equal(practiceUsageText({ answered: 3, limit: 50 }), '3 of 50 questions');
  assert.equal(practiceUsageText({ answered: 3, limit: null }), '3 answered');
  assert.equal(mockUsageText({ started: 1, limit: 4, remaining: 3 }), '1 of 4 subjects');
  assert.equal(mockUsageText({ started: 2, limit: null, remaining: null }), '2 started');
});

test('pomodoro time comes from the end time', () => {
  assert.equal(pomodoroLeftMs({ endAt: 10000 }, 4000), 6000);
  assert.equal(pomodoroLeftMs({ endAt: 1000 }, 4000), 0);
  assert.equal(pomodoroLeftMs({ minutes: 25, endAt: null }), 25 * 60000);
  assert.equal(pomodoroLeftMs({ minutes: 25, endAt: null, leftMs: 5000 }), 5000);
  assert.equal(clockText(25 * 60000), '25:00');
  assert.equal(clockText(61000), '01:01');
});
