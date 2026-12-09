// Pure helpers for the student screens (no React Native imports) so they can be unit tested in Node.

// Mirrors the web onboarding: JAMB is English plus 3 others, every other exam takes 4 to 6
export const ENGLISH_CODE = 'english';

export const subjectRuleFor = (exam) => {
  if (String(exam?.code || '').toUpperCase() === 'JAMB') {
    return { min: 4, max: 4, needsEnglish: true, text: 'JAMB: English Language plus 3 other subjects.' };
  }
  const code = exam?.code ? `${String(exam.code).toUpperCase()}: choose` : 'Choose';
  return { min: 4, max: 6, needsEnglish: false, text: `${code} 4 to 6 subjects.` };
};

export const englishOf = (subjects) =>
  (subjects || []).find((s) => String(s?.code || '').toLowerCase() === ENGLISH_CODE) || null;

// Keeps only subjects the exam offers, and puts English first when the exam needs it
export const fitSubjectsToExam = (picked, subjects, exam) => {
  const offered = new Set((subjects || []).map((s) => String(s._id)));
  let next = (picked || []).map(String).filter((id) => offered.has(id));
  const rule = subjectRuleFor(exam);
  const english = englishOf(subjects);
  if (rule.needsEnglish && english && !next.includes(String(english._id))) {
    next = [String(english._id), ...next];
  }
  return next.slice(0, rule.max);
};

export const examTileText = (exam) => {
  const count = exam?.cbt_question_count;
  const minutes = exam?.cbt_duration_minutes;
  if (!count || !minutes) return '';
  return `${count} question mock, ${minutes} minutes`;
};

// Sessions that have a score, newest first as the history endpoint returns them
export const scored = (sessions) =>
  (sessions || []).filter((s) => s && s.status !== 'in_progress' && s.percentage != null);

const avg = (list) =>
  list.length ? Math.round(list.reduce((sum, s) => sum + Number(s.percentage || 0), 0) / list.length) : null;

export const sessionSummary = (sessions) => {
  const done = scored(sessions);
  const mocks = done.filter((s) => s.mode === 'cbt');
  const best = done.length ? Math.round(Math.max(...done.map((s) => Number(s.percentage) || 0))) : null;
  return {
    finished: done.length,
    average: avg(done),
    best,
    mockAverage: avg(mocks),
    practiceCount: done.filter((s) => s.mode !== 'cbt').length,
    mockCount: mocks.length,
  };
};

// Oldest first, so the chart reads left to right. mode is 'all', 'practice' or 'cbt'
export const trendOf = (sessions, mode = 'all', size = 15) => {
  const done = scored(sessions).filter((s) => mode === 'all' || (mode === 'cbt' ? s.mode === 'cbt' : s.mode !== 'cbt'));
  return done.slice(0, size).reverse().map((s) => ({
    id: String(s._id),
    pct: Math.max(0, Math.min(100, Math.round(Number(s.percentage) || 0))),
    date: s.submitted_at || s.started_at || null,
    mode: s.mode,
  }));
};

export const findRunningSession = (sessions) =>
  (sessions || []).find((s) => s && s.status === 'in_progress') || null;

// What the dashboard suggests next, the same order as the web
export const nextStepOf = (mastery, sessions) => {
  const weak = (mastery?.recommended_topics || [])[0];
  if (weak && weak.topic && weak.subject) {
    const acc = weak.weighted_accuracy == null ? null : Math.round(weak.weighted_accuracy);
    return {
      kind: 'weak',
      title: `Give ${weak.topic.name} a boost`,
      text: `Your ${weak.subject.name} score in this topic is ${acc == null ? 'low' : `${acc}%`}. A little practice can help.`,
      action: `Practise ${weak.topic.name}`,
      subject: weak.subject,
      topic: weak.topic,
    };
  }
  if (!scored(sessions).length) {
    return {
      kind: 'first',
      title: 'Start your first practice',
      text: "Pick a subject and answer a few questions. You'll see the answer after each one.",
      action: 'Choose a subject',
    };
  }
  return {
    kind: 'mock',
    title: 'Try a timed mock',
    text: 'No weak topics right now. A mock shows how ready you are under exam time.',
    action: 'Start a mock',
  };
};

export const resetTimeText = (resetsAt) => {
  if (!resetsAt) return 'midnight';
  const d = new Date(resetsAt);
  if (Number.isNaN(d.getTime())) return 'midnight';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
};

export const practiceUsageText = (row) =>
  row?.limit == null ? `${row?.answered ?? 0} answered` : `${row.answered ?? 0} of ${row.limit} questions`;

export const mockUsageText = (mocks) => {
  if (!mocks) return '';
  if (mocks.limit == null) return `${mocks.started ?? 0} started`;
  return `${mocks.limit - (mocks.remaining ?? 0)} of ${mocks.limit} subjects`;
};

export const formatDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const shortDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export const pagesOf = (pagination, limit) => {
  const total = Number(pagination?.total) || 0;
  const pages = Number(pagination?.pages) || Math.ceil(total / (limit || 1)) || 1;
  return { total, pages: Math.max(1, pages) };
};

// Pomodoro: what is left, from the saved end time or the paused amount
export const pomodoroLeftMs = (state, now = Date.now()) => {
  if (!state) return 0;
  if (state.endAt) return Math.max(0, state.endAt - now);
  return Math.max(0, state.leftMs ?? (state.minutes || 25) * 60000);
};

export const clockText = (ms) => {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const masteryBadge = (status) =>
  ({ weak: 'Weak', developing: 'Developing', strong: 'Strong', unrated: 'Not rated yet' }[status] || 'Not rated yet');
