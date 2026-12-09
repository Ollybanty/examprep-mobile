// Deadline helpers for the Create Assignment form. Everything is in the phone's local time.

const pad = (n) => String(n).padStart(2, '0');

export const DEFAULT_DEADLINE_TIME = '18:00';

export const toDateText = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const daysFromToday = (days, now = new Date()) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + days);
  return toDateText(d);
};

// Returns { date } for a valid future deadline, or { error } saying what is wrong
export function parseDeadline(dateText, timeText, now = new Date()) {
  const dateMatch = String(dateText || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!dateMatch) return { error: 'Enter the date as YYYY-MM-DD, e.g. 2026-12-31.' };
  const timeMatch = String(timeText || DEFAULT_DEADLINE_TIME).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!timeMatch) return { error: 'Enter the time as HH:MM, e.g. 18:00.' };

  const [year, month, day] = dateMatch.slice(1).map(Number);
  const [hour, minute] = timeMatch.slice(1).map(Number);
  if (hour > 23 || minute > 59) return { error: 'Enter a real time between 00:00 and 23:59.' };

  const date = new Date(year, month - 1, day, hour, minute);
  // new Date rolls 31 February into March, so check nothing moved
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { error: 'That date does not exist. Check the day and month.' };
  }
  if (date.getTime() <= now.getTime()) return { error: 'The deadline must be in the future.' };
  return { date };
}

// Same sum as the backend, so the hint matches the timer students get
export const timedMinutes = (count, exam) => {
  const perExam = Number(exam?.cbt_question_count);
  const duration = Number(exam?.cbt_duration_minutes);
  if (!perExam || !duration || !count) return null;
  return Math.max(1, Math.round((count * duration) / perExam));
};
