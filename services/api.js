import axios from 'axios';
import { Platform } from 'react-native';
import { tokenStore } from './tokenStore';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://examprep-ng-api.onrender.com';

// Optional second address for the same backend, tried only after direct calls fail.
// Off unless set, so passwords and tokens never go through a server we do not run.
export const FALLBACK_API_URL = process.env.EXPO_PUBLIC_API_FALLBACK_URL || '';

const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  // The backend runs on Render's free tier and cold-starts for 30-60s after
  // ~15min idle. 20s was too short and timed out mid-wake, surfacing as a
  // generic "Registration failed". 60s comfortably covers a cold start.
  timeout: 60000,
});

api.interceptors.request.use(async (config) => {
  const token = await tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Cold-start tolerance: the backend sleeps for ~15 min, then takes 30-60 s to
// wake. If the first request dies mid-wake (timeout / connection reset), wait
// 3 s and try once more — that is usually past the wake-up window.
const RETRYABLE_CODES = new Set(['ECONNABORTED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED']);

// App.js sets this, so an expired or revoked login anywhere sends the user back to log in
let onUnauthorized = () => {};
export const setOnUnauthorized = (fn) => { onUnauthorized = fn || (() => {}); };

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err?.config;
    if (!err || !cfg) throw err;
    const status = err?.response?.status;
    // A wrong password on the login form is also a 401, so auth calls are left alone
    if (status === 401 && !String(cfg.url || '').startsWith('/auth/')) onUnauthorized();
    // A 503 that carries an error code (AI or email not set up) is a real answer, so it is not retried
    const isNetworkFailure =
      !err.response || RETRYABLE_CODES.has(err.code) ||
      ((status === 502 || status === 503 || status === 504) && !err.response?.data?.error?.code);
    if (!isNetworkFailure) throw err;
    if (!cfg.__coldStartRetried) {
      cfg.__coldStartRetried = true;
      await new Promise((r) => setTimeout(r, 3000));
      return api(cfg);
    }
    if (!cfg.__fallbackTried && FALLBACK_API_URL) {
      cfg.__fallbackTried = true;
      cfg.baseURL = FALLBACK_API_URL;
      return api(cfg);
    }
    throw err;
  },
);

// The server's error message, with every field problem when there are several
export const errorText = (err, fallback = 'Please try again.') => {
  const e = err?.response?.data?.error;
  const details = Array.isArray(e?.details) ? e.details.map((d) => d?.message).filter(Boolean) : [];
  if (details.length > 1) return [...new Set(details)].join('. ');
  return e?.message || details[0] || fallback;
};
export const errorCode = (err) => err?.response?.data?.error?.code || '';

// Backend replies are shaped as { message?, data: {...} }.
export const unwrap = (res) => res?.data?.data ?? res?.data ?? {};

// Some endpoints return { data: [...] } (array) while older/mobile code expects { key: [...] }.
export const unwrapList = (res, key) => {
  const data = unwrap(res);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(res?.data?.[key])) return res.data[key];
  return [];
};

// Render free tier sleeps when idle; the first call can take 20-60s while it
// wakes. Fire this on app launch so the server is awake before the user acts.
export const pingHealth = () => api.get('/health', { timeout: 45000 }).catch(() => null);

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  verifyOtp: (email, code) => api.post('/auth/verify-otp', { email, code }),
  resendOtp: (email) => api.post('/auth/resend-otp', { email }),
  login: (email, password) => api.post('/auth/login', { email, password }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (email, code, new_password) =>
    api.post('/auth/reset-password', { email, code, new_password }),
  getMe: () => api.get('/users/me'),
  completeOnboarding: (exam_id, subject_ids) =>
    api.patch('/users/me/onboarding', { exam_id, subject_ids }),
  updateSettings: (settings) => api.patch('/users/me/settings', settings),
  // token passed in, it is already removed from the phone
  logout: (token) =>
    api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }),
  usage: (examId) => api.get('/users/me/usage', { params: examId ? { exam_id: examId } : {} }),
};

const isMissingRoute = (err) => err?.response?.status === 404;

// Older deployments do not have /years. Derive it from the safe /questions
// projection instead; listQuestions caps limit at 50, so page through it.
const yearsFromQuestions = async (examId, subjectId) => {
  const years = new Set();
  let page = 1;
  for (;;) {
    const res = await api.get('/questions', {
      params: { exam_id: examId, subject_id: subjectId, page, limit: 50 },
    });
    const payload = unwrap(res);
    const rows = Array.isArray(payload) ? payload : payload?.questions || [];
    rows.forEach((row) => {
      const year = Number(row?.year);
      if (Number.isFinite(year) && year > 0) years.add(year);
    });
    const pagination = payload?.pagination;
    if (!pagination || page >= Number(pagination.totalPages || pagination.pages || 1)) break;
    page += 1;
  }
  return { data: { years: [...years].sort((a, b) => b - a), source: 'questions' } };
};

export const catalogAPI = {
  exams: () => api.get('/exams'),
  subjects: (examId) => api.get('/subjects', { params: { exam_id: examId } }),
  topics: (subjectId) => api.get('/topics', { params: { subject_id: subjectId } }),
  years: async (examId, subjectId) => {
    try {
      return await api.get('/years', { params: { exam_id: examId, subject_id: subjectId } });
    } catch (err) {
      if (!isMissingRoute(err)) throw err;
      return yearsFromQuestions(examId, subjectId);
    }
  },
};

export const sessionAPI = {
  start: (data) => api.post('/sessions', data),
  answer: (sessionId, data) => api.patch(`/sessions/${sessionId}/answer`, data),
  submit: (sessionId) => api.post(`/sessions/${sessionId}/submit`),
  get: (sessionId) => api.get(`/sessions/${sessionId}`),
  review: (sessionId) => api.get(`/sessions/${sessionId}/review`),
  history: (params = {}) => api.get('/sessions/history', { params }),
};

export const analyticsAPI = {
  mastery: (subjectId) => api.get('/analytics/mastery', { params: subjectId ? { subject_id: subjectId } : {} }),
};

export const classesAPI = {
  list: () => api.get('/classes'),
  join: (joinCode) => api.post('/classes/join', { join_code: joinCode }),
  assignments: (classId, params = {}) => api.get(`/classes/${classId}/assignments`, { params }),
  results: (classId, params = {}) => api.get(`/classes/${classId}/results`, { params }),
  exportPath: (classId) => `/classes/${classId}/results/export`,
  resultsExport: (classId) =>
    api.get(`/classes/${classId}/results/export`, { responseType: 'text', transformResponse: [(data) => data] }),
};

export const bookmarksAPI = {
  list: (params = {}) => api.get('/bookmarks', { params }),
  toggle: (questionId) => api.post(`/questions/${questionId}/bookmark`),
};

export const questionsAPI = {
  // Question bank browse: answers are not included
  list: (params = {}) => api.get('/questions', { params }),
};

export const reportsAPI = {
  reportQuestion: (questionId, reason) => api.post(`/questions/${questionId}/report`, { reason }),
};

export const teacherAPI = {
  createClass: (data) => api.post('/classes', data),
  listClasses: () => api.get('/classes'),
  classStudents: (classId, params = {}) => api.get(`/classes/${classId}/students`, { params }),
  createAssignment: (classId, data) => api.post(`/classes/${classId}/assignments`, data),
  assignments: (classId, params = {}) => api.get(`/classes/${classId}/assignments`, { params }),
  results: (classId, params = {}) => api.get(`/classes/${classId}/results`, { params }),
  exportPath: (classId) => `/classes/${classId}/results/export`,
  resultsExport: (classId) =>
    api.get(`/classes/${classId}/results/export`, { responseType: 'text', transformResponse: [(data) => data] }),
};

export const adminAPI = {
  analytics: (params = {}) => api.get('/admin/analytics', { params }),
  users: (params = {}) => api.get('/admin/users', { params }),
  updateUser: (id, data) => api.patch(`/admin/users/${id}`, data),
  teachers: (params = {}) => api.get('/admin/teachers', { params }),
  approveTeacher: (id, decision) => api.patch(`/admin/teachers/${id}/approval`, { decision }),
  inviteAdmin: (email) => api.post('/admin/invites', { email }),
  questions: (params = {}) => api.get('/admin/questions', { params }),
  question: (id) => api.get(`/admin/questions/${id}`),
  questionStatus: (id, status) => api.patch(`/admin/questions/${id}/status`, { status }),
  reports: (params = {}) => api.get('/admin/reports', { params }),
  resolveReport: (id, action, resolution) => api.patch(`/admin/reports/${id}`, { action, resolution }),
  createQuestion: (data) => api.post('/admin/questions', data),
  updateQuestion: (id, data) => api.patch(`/admin/questions/${id}`, data),
  draftExplanation: (id) => api.post(`/admin/questions/${id}/draft-explanation`),
  bulkQuestions: async (csvText) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      form.append('file', new Blob([csvText], { type: 'text/csv' }), 'questions.csv');
    } else {
      // Phones upload files by uri, so write the text to a cache file first
      const { File, Paths } = await import('expo-file-system');
      const file = new File(Paths.cache, `questions-${Date.now()}.csv`);
      file.create({ overwrite: true });
      await file.write(csvText);
      form.append('file', { uri: file.uri, name: 'questions.csv', type: 'text/csv' });
    }
    return api.post('/admin/questions/bulk-csv', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
};

export default api;
