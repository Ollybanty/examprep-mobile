import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStreak, dayKeyOf, daysUntil, uniqueDays } from './streaks.js';

const today = new Date(2026, 11, 9); // 9 Dec 2026

test('dayKeyOf formats local dates and rejects invalid input', () => {
  assert.equal(dayKeyOf(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(dayKeyOf('2026-12-09T10:00:00'), '2026-12-09');
  assert.equal(dayKeyOf('not-a-date'), null);
  assert.equal(dayKeyOf(null), null);
});

test('uniqueDays dedupes multiple sessions on the same day', () => {
  const days = uniqueDays(['2026-12-09T08:00:00', '2026-12-09T21:00:00', '2026-12-08T09:00:00', null]);
  assert.deepEqual(days, ['2026-12-08', '2026-12-09']);
});

test('current streak counts today backwards, yesterday keeps it alive', () => {
  const alive = computeStreak(['2026-12-07', '2026-12-08'], today);
  assert.equal(alive.current, 2);
  const broken = computeStreak(['2026-12-06', '2026-12-07'], today);
  assert.equal(broken.current, 0);
  const todayOnly = computeStreak(['2026-12-09'], today);
  assert.equal(todayOnly.current, 1);
});

test('longest streak and thisWeek are computed across gaps', () => {
  const s = computeStreak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-08', '2026-12-09'], today);
  assert.equal(s.longest, 3);
  assert.equal(s.current, 2);
  assert.equal(s.thisWeek, 3); // 3, 8 and 9 Dec fall in the last 7 days
  assert.equal(s.activeDays, 5);
});

test('daysUntil handles future, today, past and invalid dates', () => {
  assert.equal(daysUntil('2026-12-25', today), 16);
  assert.equal(daysUntil('2026-12-09', today), 0);
  assert.equal(daysUntil('2026-12-01', today), -8);
  assert.equal(daysUntil('', today), null);
  assert.equal(daysUntil('garbage', today), null);
});
