import { sessionAPI } from './api';

// 100 is the most the history endpoint returns at once, so counts come from pagination.total
export async function fetchHistory(params = {}) {
  const res = await sessionAPI.history({ limit: 100, ...params });
  const body = res?.data || {};
  const sessions = Array.isArray(body.data) ? body.data : [];
  return { sessions, total: body.pagination?.total ?? sessions.length };
}

// Running sessions have no score yet, so they stay out of averages
export const finishedSessions = (sessions) =>
  sessions.filter((s) => s.status !== 'in_progress' && s.percentage != null);

export const averageScore = (sessions) => {
  const done = finishedSessions(sessions);
  if (!done.length) return null;
  return Math.round(done.reduce((sum, s) => sum + Number(s.percentage), 0) / done.length);
};

export const findRunningMock = (sessions) =>
  sessions.find((s) => s.mode === 'cbt' && s.status === 'in_progress');

export const resumeSession = (navigation, session) =>
  navigation.navigate(session.mode === 'cbt' ? 'CBT' : 'Practice', { resumeSessionId: session._id });
