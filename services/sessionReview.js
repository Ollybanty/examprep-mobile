// Plain helpers for the practice and mock screens, kept free of React Native so they can be tested

// The server takes 1 to 50 questions for a practice (RULES.PRACTICE_MAX_QUESTIONS)
export const PRACTICE_MAX_QUESTIONS = 50;

// Answering or clearing after the mock's time ran out, or after another device submitted it
export const SESSION_FINISHED_CODES = ['SESSION_EXPIRED', 'SESSION_FINISHED'];

// A whole number from 1 to 50, or null when the text is not one
export function parseQuestionCount(text) {
  const value = String(text ?? '').trim();
  if (!/^\d+$/.test(value)) return null;
  const count = Number(value);
  return count >= 1 && count <= PRACTICE_MAX_QUESTIONS ? count : null;
}

// "B: The option text", or just the label when the text is missing
export function optionText(options, label) {
  if (!label) return '';
  const list = Array.isArray(options) ? options : [];
  const match = list.find((o) => o && o.label === label);
  return match?.text ? `${label}: ${match.text}` : label;
}

// "6m 12s" from two dates, or null when either is missing
export function timeTaken(start, end) {
  if (!start || !end) return null;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const seconds = Math.round(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return hours ? `${hours}h ${mins}m ${secs}s` : `${mins}m ${secs}s`;
}

// The review gives each question an outcome of correct, wrong or skipped
export const outcomeOf = (q) => {
  if (q?.outcome) return q.outcome;
  if (!q?.selected_option) return 'skipped';
  return q.is_correct ? 'correct' : 'wrong';
};

export const REVIEW_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'wrong', label: 'Wrong' },
  { key: 'skipped', label: 'Skipped' },
  { key: 'correct', label: 'Correct' },
  { key: 'flagged', label: 'Flagged' },
];

export function filterReview(questions, filter) {
  const list = Array.isArray(questions) ? questions : [];
  if (filter === 'flagged') return list.filter((q) => q?.is_flagged_for_review);
  if (!filter || filter === 'all') return list;
  return list.filter((q) => outcomeOf(q) === filter);
}

export function reviewCounts(questions) {
  const counts = { all: 0, wrong: 0, skipped: 0, correct: 0, flagged: 0 };
  (Array.isArray(questions) ? questions : []).forEach((q) => {
    counts.all += 1;
    counts[outcomeOf(q)] += 1;
    if (q?.is_flagged_for_review) counts.flagged += 1;
  });
  return counts;
}

// The text for the finish confirm in practice
export function finishPracticeMessage(total, answered) {
  const left = Math.max(0, total - answered);
  if (left === 0) return "You've answered every question. Ready to see your result?";
  return `You have ${left} unanswered ${left === 1 ? 'question' : 'questions'}. ${left === 1 ? 'It will' : 'They will'} count as skipped.`;
}

// The text for the submit confirm in a mock
export function submitMockMessage(total, answered, flagged) {
  const left = Math.max(0, total - answered);
  const parts = [`You answered ${answered} of ${total} questions.`];
  if (left) parts.push(`${left} ${left === 1 ? 'is' : 'are'} unanswered and will count as skipped.`);
  if (flagged) parts.push(`${flagged} ${flagged === 1 ? 'is' : 'are'} flagged for review.`);
  parts.push("You can't change your answers after you submit.");
  return parts.join(' ');
}
