import { authAPI, unwrap } from './api';
import { isProUser } from './plan';

export { isProUser };

// The server owns the free plan limits (per exam and subject, 403 QUOTA_EXCEEDED). The app only reads them.


// leave examId out for the target exam
export const fetchUsage = async (examId) => unwrap(await authAPI.usage(examId));

export const subjectUsage = (usage, subjectId) =>
  (usage?.practice || []).find((row) => String(row.subject_id) === String(subjectId));

export const isQuotaError = (err) => err?.response?.data?.error?.code === 'QUOTA_EXCEEDED';
