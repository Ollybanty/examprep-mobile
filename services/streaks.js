// Pure streak helpers (no React Native imports) so they can be unit tested in Node.

export const dayKeyOf = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const uniqueDays = (values) => {
  const days = new Set();
  (values || []).forEach((v) => {
    const k = dayKeyOf(v);
    if (k) days.add(k);
  });
  return [...days].sort();
};

const shiftDay = (key, delta) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return dayKeyOf(date);
};

export const computeStreak = (values, today = new Date()) => {
  const days = uniqueDays(values);
  const set = new Set(days);
  const todayKey = dayKeyOf(today) || dayKeyOf(new Date());

  let longest = 0;
  let run = 0;
  let prev = null;
  days.forEach((k) => {
    run = prev && shiftDay(prev, 1) === k ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = k;
  });

  let current = 0;
  let cursor = set.has(todayKey) ? todayKey : shiftDay(todayKey, -1);
  while (set.has(cursor)) {
    current += 1;
    cursor = shiftDay(cursor, -1);
  }

  let thisWeek = 0;
  for (let i = 0; i < 7; i += 1) {
    if (set.has(shiftDay(todayKey, -i))) thisWeek += 1;
  }

  return { current, longest, thisWeek, activeDays: days.length, lastActiveDay: days[days.length - 1] || null };
};

export const sessionDateOf = (s) =>
  s?.created_at || s?.started_at || s?.createdAt || s?.startedAt || s?.submitted_at || s?.date || null;

export const daysUntil = (dateStr, today = new Date()) => {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.ceil((target.getTime() - start.getTime()) / 86400000);
};
