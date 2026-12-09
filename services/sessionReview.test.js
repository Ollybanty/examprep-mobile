import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterReview,
  finishPracticeMessage,
  optionText,
  parseQuestionCount,
  reviewCounts,
  submitMockMessage,
  timeTaken,
} from './sessionReview.js';

test('question count must be a whole number from 1 to 50', () => {
  assert.equal(parseQuestionCount('10'), 10);
  assert.equal(parseQuestionCount(' 1 '), 1);
  assert.equal(parseQuestionCount('50'), 50);
  assert.equal(parseQuestionCount('0'), null);
  assert.equal(parseQuestionCount('51'), null);
  assert.equal(parseQuestionCount('2.5'), null);
  assert.equal(parseQuestionCount(''), null);
});

test('option text joins the label and text', () => {
  const options = [{ label: 'A', text: 'Lagos' }, { label: 'B', text: 'Abuja' }];
  assert.equal(optionText(options, 'B'), 'B: Abuja');
  assert.equal(optionText(options, 'D'), 'D');
  assert.equal(optionText(options, null), '');
});

test('time taken reads like the web app', () => {
  assert.equal(timeTaken('2026-12-09T10:00:00Z', '2026-12-09T10:06:12Z'), '6m 12s');
  assert.equal(timeTaken('2026-12-09T10:00:00Z', '2026-12-09T11:01:05Z'), '1h 1m 5s');
  assert.equal(timeTaken(null, '2026-12-09T10:06:12Z'), null);
});

const review = [
  { _id: '1', outcome: 'correct', selected_option: 'A', is_flagged_for_review: false },
  { _id: '2', outcome: 'wrong', selected_option: 'B', is_flagged_for_review: true },
  { _id: '3', outcome: 'skipped', selected_option: null, is_flagged_for_review: true },
  { _id: '4', outcome: 'skipped', selected_option: null },
];

test('review counts and filters', () => {
  assert.deepEqual(reviewCounts(review), { all: 4, wrong: 1, skipped: 2, correct: 1, flagged: 2 });
  assert.deepEqual(filterReview(review, 'skipped').map((q) => q._id), ['3', '4']);
  assert.deepEqual(filterReview(review, 'flagged').map((q) => q._id), ['2', '3']);
  assert.equal(filterReview(review, 'all').length, 4);
});

test('confirm messages count what is left', () => {
  assert.match(finishPracticeMessage(10, 7), /3 unanswered questions\. They will count as skipped/);
  assert.match(finishPracticeMessage(10, 10), /answered every question/);
  assert.match(submitMockMessage(40, 38, 1), /2 are unanswered.*1 is flagged.*can't change/);
});
