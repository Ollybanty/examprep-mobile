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

export const PERIOD_CHOICES = [7, 30, 90];

const num = (v) => (v == null ? '—' : v);

// The numbers the web dashboard shows, grouped the same way
export function statGroups(data) {
  if (!data) return [];
  const roles = data.users?.by_role || {};
  const act = data.activity || {};
  const cls = data.classes || {};
  const ns = data.north_star?.practice_sessions_per_active_student;
  return [
    {
      title: 'Users',
      items: [
        { label: 'Students', value: num(roles.student) },
        { label: 'Teachers', value: num(roles.teacher) },
        { label: 'Admins', value: num(roles.admin) },
        { label: 'New in period', value: num(data.users?.new_in_period) },
      ],
    },
    {
      title: 'Activity',
      items: [
        { label: 'Active students', value: num(act.active_students) },
        { label: 'Practices finished', value: num(act.practice_sessions_completed) },
        { label: 'Mocks finished', value: num(act.cbt_mocks_completed) },
        { label: 'Questions answered', value: num(act.questions_answered) },
        // null means nobody was active, so there is nothing to divide by
        { label: 'Practices per active student', value: ns == null ? '—' : ns },
      ],
    },
    {
      title: 'Classes',
      items: [
        { label: 'Active classes', value: num(cls.active_classes) },
        { label: 'New assignments', value: num(cls.assignments_created_in_period) },
      ],
    },
  ];
}

// One bar per status, width as a share of all questions
export function questionBars(data) {
  const byStatus = data?.content?.questions_by_status || {};
  const total = sum(byStatus) || 1;
  return ['published', 'reviewed', 'draft', 'flagged'].map((status) => {
    const count = Number(byStatus[status]) || 0;
    return { status, count, percent: Math.round((count / total) * 100) };
  });
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Links to the queues that have work waiting, in the order the web shows them
export function needsAttention(data) {
  if (!data) return [];
  const items = [];
  const pending = Number(data.users?.pending_teachers) || 0;
  const reports = Number(data.content?.open_reports) || 0;
  const flagged = Number(data.content?.questions_by_status?.flagged) || 0;
  if (pending) items.push({ key: 'teachers', text: `${plural(pending, 'teacher')} waiting for approval`, route: 'TeachersAdmin', params: { status: 'pending' } });
  if (reports) items.push({ key: 'reports', text: `${plural(reports, 'open report')} from students`, route: 'ReportsAdmin', params: { status: 'open' } });
  if (flagged) items.push({ key: 'flagged', text: `${plural(flagged, 'flagged question')} hidden from students`, route: 'ExamManagement', params: { status: 'flagged' } });
  return items;
}
