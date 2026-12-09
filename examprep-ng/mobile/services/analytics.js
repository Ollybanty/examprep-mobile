// GET /admin/analytics groups its numbers (users, activity, content, classes), so pick out the headline ones here

const sum = (obj) => Object.values(obj || {}).reduce((a, v) => a + (Number(v) || 0), 0);

export function headlineStats(data) {
  if (!data) return {};
  const activity = data.activity || {};
  const sessions = activity.practice_sessions_completed != null || activity.cbt_mocks_completed != null
    ? (Number(activity.practice_sessions_completed) || 0) + (Number(activity.cbt_mocks_completed) || 0)
    : undefined;
  return {
    students: data.users?.by_role?.student,
    teachers: data.users?.by_role?.teacher,
    questions: data.content?.questions_by_status ? sum(data.content.questions_by_status) : undefined,
    openReports: data.content?.open_reports,
    sessions,
    days: data.period?.days,
  };
}

// Every number in the response with a readable label, e.g. "users by role student"
export function allNumbers(data, prefix = '') {
  if (!data || typeof data !== 'object') return [];
  return Object.entries(data).flatMap(([key, value]) => {
    const label = `${prefix}${prefix ? ' ' : ''}${key.replace(/_/g, ' ')}`;
    if (typeof value === 'number') return [[label, value]];
    if (value && typeof value === 'object' && !Array.isArray(value)) return allNumbers(value, label);
    return [];
  });
}
