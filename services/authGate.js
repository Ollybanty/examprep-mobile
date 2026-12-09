// Keep this in step with frontend/src/utils/authGate.js. A student only
// finishes setup with a target exam and at least four selected subjects; if an
// auth response omits onboarding_complete, derive it from the profile instead
// of letting the student drop into the dashboard.
const MIN_SUBJECTS = 4;

export function needsStudentOnboarding(user) {
  if (!user || user.role !== 'student') return false;
  if (typeof user.onboarding_complete === 'boolean') {
    return !user.onboarding_complete;
  }

  const hasExam = Boolean(user.target_exam);
  const subjectCount = Array.isArray(user.selected_subjects)
    ? user.selected_subjects.length
    : 0;
  return !(hasExam && subjectCount >= MIN_SUBJECTS);
}
