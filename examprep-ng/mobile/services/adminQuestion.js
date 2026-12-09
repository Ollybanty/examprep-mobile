// Question rules shared by Exam Management and the question editor. They match the backend.

export const SOURCE_NAMES = { manual: 'Typed in', csv: 'CSV', ai: 'AI' };

export const STATUS_NAMES = { draft: 'Draft', reviewed: 'Reviewed', published: 'Published', flagged: 'Flagged' };

// Where each status can move to, same as PATCH /admin/questions/:id/status
export const NEXT_STATUS = {
  draft: ['reviewed'],
  reviewed: ['published', 'draft'],
  published: ['draft'],
  flagged: ['published', 'draft'],
};

export const STATUS_BUTTONS = { reviewed: 'Mark as reviewed', published: 'Publish', draft: 'Back to draft' };

export const STATUS_CONFIRM = {
  reviewed: { title: 'Mark as reviewed?', text: 'This says the question has been checked and is ready to publish.' },
  published: { title: 'Publish this question?', text: 'Students will start seeing it in practice and mock exams. Publishing needs a topic and an explanation.' },
  draft: { title: 'Move back to draft?', text: "Students will stop seeing this question until it's published again." },
};

export const LIMITS = { stem: 2000, option: 500, explanation: 5000, reason: 300 };

export const CSV_COLUMNS = 'exam, subject, topic, year, stem_text, option_a, option_b, option_c, option_d, correct_option, explanation_text';
