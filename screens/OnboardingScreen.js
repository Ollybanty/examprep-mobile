import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { authAPI, catalogAPI, errorText, unwrap, unwrapList } from '../services/api';
import { needsStudentOnboarding } from '../services/authGate';
import { examIdOf, selectedSubjectIds } from '../services/ui';
import { englishOf, examTileText, fitSubjectsToExam, subjectRuleFor } from '../services/studentStats';
import FigmaButton from '../components/FigmaButton';
import BrandMark from '../components/BrandMark';
import AsyncStorage from '@react-native-async-storage/async-storage';

const GOALS = ['Improve my understanding', 'Pass my exam', 'Practice daily', 'Build confidence'];
const TIMES = ['15 min', '30 min', '1 hour', '2+ hours'];

export default function OnboardingScreen({ navigation, route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user, refreshUser, logout, showFlash } = useContext(AuthContext);
  // Decided once, so finishing first time setup does not flip the screen into edit mode halfway
  const [editing] = useState(() => Boolean(route?.params?.edit) || !needsStudentOnboarding(user));
  const [step, setStep] = useState('exam'); // exam | subjects | prefs | success
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [examId, setExamId] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [goal, setGoal] = useState('');
  const [studyTime, setStudyTime] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);

  const exam = exams.find((e) => String(e._id) === String(examId)) || null;
  const rule = subjectRuleFor(exam);
  const english = rule.needsEnglish ? englishOf(subjects) : null;

  const loadSubjects = useCallback(async (id, keep, examDoc) => {
    setLoadingSubjects(true);
    try {
      const list = unwrapList(await catalogAPI.subjects(id), 'subjects');
      setSubjects(list);
      setSelectedSubjects(fitSubjectsToExam(keep, list, examDoc));
    } catch (e) {
      setSubjects([]);
      setMessage(errorText(e, 'Could not load subjects for this exam.'));
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      const list = unwrapList(await catalogAPI.exams(), 'exams');
      setExams(list);
      // Changing later: start from what the student has now
      const current = editing ? String(examIdOf(user) || '') : '';
      const currentExam = list.find((e) => String(e._id) === current);
      if (currentExam) {
        setExamId(current);
        await loadSubjects(current, selectedSubjectIds(user).map(String), currentExam);
      }
    } catch (e) {
      setExams([]);
      setMessage(errorText(e, 'Could not load exams. Check your connection.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, loadSubjects]);

  useEffect(() => { void loadExams(); }, [loadExams, attempt]);

  const chooseExam = (id) => {
    if (String(id) === String(examId)) return;
    setMessage('');
    setExamId(String(id));
    loadSubjects(id, selectedSubjects, exams.find((e) => String(e._id) === String(id)));
  };

  const toggleSubject = (id) => {
    const key = String(id);
    if (english && key === String(english._id)) return;
    setMessage('');
    if (selectedSubjects.includes(key)) {
      setSelectedSubjects((prev) => prev.filter((item) => item !== key));
      return;
    }
    if (selectedSubjects.length >= rule.max) {
      setMessage(`You can only pick ${rule.max} subjects. Remove one first.`);
      return;
    }
    setSelectedSubjects((prev) => [...prev, key]);
  };

  const subjectsValid = selectedSubjects.length >= rule.min && selectedSubjects.length <= rule.max;

  const afterSubjects = () => {
    if (!subjectsValid) { setMessage(rule.text); return; }
    if (editing) { submit(); return; }
    setStep('prefs');
  };

  const submit = async () => {
    if (!examId) { setMessage('Please choose your exam.'); return; }
    if (!subjectsValid) { setMessage(rule.text); return; }
    setSaving(true);
    setMessage('');
    try {
      const res = await authAPI.completeOnboarding(examId, selectedSubjects);
      const saved = unwrap(res).user;
      if (editing) {
        await refreshUser();
        showFlash?.('Your exam and subjects are saved.');
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.replace('Main');
        return;
      }
      // The settings API only accepts focus_mode_enabled, so goal and time are kept on this device
      await AsyncStorage.setItem('study_prefs_v1', JSON.stringify({ goal, studyTime })).catch(() => {});
      let fresh = await refreshUser();
      if (!fresh || needsStudentOnboarding(fresh)) fresh = saved;
      if (fresh && !needsStudentOnboarding(fresh)) {
        setStep('success');
        return;
      }
      setMessage('Setup saved, but we could not confirm it. Please try again.');
    } catch (e) {
      setMessage(errorText(e, 'Could not save your setup. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator color={colors.brand} size="large" />
        <Text style={styles.subtitle}>Getting your exams ready…</Text>
      </View>
    );
  }

  if (step === 'success') {
    return (
      <View style={[styles.container, styles.successWrap]}>
        <View style={styles.successIcon}>
          <Ionicons name="checkmark" size={44} color={colors.white} />
        </View>
        <Text style={styles.title}>You're all set!</Text>
        <Text style={styles.subtitle}>Your learning journey starts here. Let's help you prepare confidently for your examinations.</Text>
        <View style={styles.profileCard}>
          <Text style={styles.profileTitle}>Your learning profile</Text>
          <Text style={styles.profileLine}>Examinations   {exam?.name || exam?.code || 'Selected exam'}</Text>
          <Text style={styles.profileLine}>Subjects             {subjects.filter((s) => selectedSubjects.includes(String(s._id))).map((s) => s.name).slice(0, 3).join(', ') || 'Selected subjects'}</Text>
          <Text style={styles.profileLine}>Study goals      {goal || 'Set your goal'}</Text>
        </View>
        <FigmaButton title="Continue" onPress={() => navigation.replace('Main')} style={{ width: '100%', marginTop: 24 }} testID="onboarding-done" />
      </View>
    );
  }

  const stepTotal = editing ? 2 : 3;
  const stepIndex = step === 'exam' ? 1 : step === 'subjects' ? 2 : 3;
  const heading = editing
    ? 'Change your exam or subjects'
    : step === 'exam' ? 'Examination Selection' : step === 'subjects' ? 'Choose your subjects' : 'Learning preferences';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <BrandMark width={180} height={45} style={{ marginBottom: 24 }} />
        <Text style={styles.step}>STEP {stepIndex} OF {stepTotal}</Text>
        <Text style={styles.title}>{heading}</Text>
        <Text style={styles.subtitle}>
          {step === 'exam' && 'Choose the exam you are preparing for.'}
          {step === 'subjects' && rule.text}
          {step === 'prefs' && "Let's create a study routine that works for you."}
        </Text>
      </View>

      {message ? <View style={styles.notice}><Text style={styles.noticeText}>{message}</Text></View> : null}

      {step === 'exam' && (
        <>
          <View style={styles.row}>
            {exams.map((item) => {
              const active = String(examId) === String(item._id);
              const detail = examTileText(item);
              return (
                <TouchableOpacity
                  key={item._id}
                  style={[styles.examCard, active && styles.examCardActive]}
                  onPress={() => chooseExam(item._id)}
                  activeOpacity={0.85}
                  testID={`onboarding-exam-${String(item.code || item._id).toLowerCase()}`}
                >
                  <View style={[styles.radio, active && styles.radioActive]}>{active ? <View style={styles.radioDot} /> : null}</View>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={[styles.examText, active && styles.examTextActive]}>{item.name || item.code}</Text>
                    {detail ? <Text style={styles.examDetail}>{detail}</Text> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          {exams.length === 0 ? (
            <TouchableOpacity style={styles.retry} onPress={() => { setMessage(''); setAttempt((v) => v + 1); }}><Text style={styles.retryText}>Retry exams</Text></TouchableOpacity>
          ) : null}
          <FigmaButton
            title="Continue"
            onPress={() => (examId ? setStep('subjects') : setMessage('Choose an exam to continue.'))}
            style={{ marginTop: 24 }}
            testID="onboarding-exam-continue"
          />
        </>
      )}

      {step === 'subjects' && (
        <>
          {loadingSubjects ? <ActivityIndicator color={colors.brand} style={{ marginVertical: 20 }} /> : (
            <View style={styles.row}>
              {subjects.map((subject) => {
                const key = String(subject._id);
                const active = selectedSubjects.includes(key);
                const locked = Boolean(english && key === String(english._id));
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.subjectChip, active && styles.subjectChipActive]}
                    onPress={() => toggleSubject(key)}
                    activeOpacity={locked ? 1 : 0.85}
                    disabled={locked}
                    testID={`onboarding-subject-${String(subject.code || key).toLowerCase()}`}
                  >
                    <Text style={[styles.subjectText, active && styles.subjectTextActive]}>{subject.name}</Text>
                    {locked ? <Text style={styles.requiredText}>Required</Text> : null}
                    {active ? <Ionicons name={locked ? 'lock-closed' : 'checkmark-circle'} size={15} color={colors.brand} style={{ marginLeft: 6 }} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          <Text style={styles.counter} testID="onboarding-subject-count">{selectedSubjects.length} of {rule.max} chosen</Text>
          <FigmaButton
            title={editing ? 'Save changes' : 'Continue'}
            onPress={afterSubjects}
            loading={editing && saving}
            disabled={loadingSubjects}
            style={{ marginTop: 18 }}
            testID="onboarding-subjects-continue"
          />
          <TouchableOpacity style={styles.secondaryLink} onPress={() => setStep('exam')} disabled={saving}><Text style={styles.secondaryText}>Back</Text></TouchableOpacity>
        </>
      )}

      {step === 'prefs' && (
        <>
          <Text style={styles.label}>Your preparation goal</Text>
          <View style={styles.row}>
            {GOALS.map((g) => {
              const active = goal === g;
              return (
                <TouchableOpacity key={g} style={[styles.subjectChip, active && styles.subjectChipActive]} onPress={() => setGoal(g)}>
                  <Text style={[styles.subjectText, active && styles.subjectTextActive]}>{g}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.label}>How much time can you study daily</Text>
          <View style={styles.row}>
            {TIMES.map((t) => {
              const active = studyTime === t;
              return (
                <TouchableOpacity key={t} style={[styles.examCard, active && styles.examCardActive, { minWidth: '47%' }]} onPress={() => setStudyTime(t)}>
                  <View style={[styles.radio, active && styles.radioActive]}>{active ? <View style={styles.radioDot} /> : null}</View>
                  <Text style={[styles.examText, active && styles.examTextActive]}>{t}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <FigmaButton title="Finish setup" onPress={submit} loading={saving} style={{ marginTop: 24 }} testID="onboarding-finish" />
          <TouchableOpacity style={styles.secondaryLink} onPress={() => setStep('subjects')} disabled={saving}><Text style={styles.secondaryText}>Back</Text></TouchableOpacity>
        </>
      )}

      {editing ? (
        <TouchableOpacity style={styles.secondaryLink} onPress={() => navigation.goBack()} disabled={saving} testID="onboarding-cancel">
          <Text style={styles.secondaryText}>Cancel</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.secondaryLink} onPress={logout} disabled={saving}>
          <Text style={styles.secondaryText}>Use another account</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    content: { padding: 24, paddingTop: 48, paddingBottom: 40 },
    centered: { justifyContent: 'center', alignItems: 'center' },
    top: { alignItems: 'center', marginBottom: 8 },
    step: { color: colors.brand, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10 },
    title: { color: colors.primaryDark, fontSize: 32, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
    subtitle: { color: colors.textBody, fontSize: 14, lineHeight: 21, marginBottom: 20, textAlign: 'center' },
    notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 16 },
    noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
    label: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginTop: 16, marginBottom: 12 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    examCard: { minWidth: '47%', flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
    examCardActive: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
    radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.line, marginRight: 10, alignItems: 'center', justifyContent: 'center' },
    radioActive: { borderColor: colors.brand },
    radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
    examText: { color: colors.textBody, fontSize: 14, fontWeight: '600', flexShrink: 1 },
    examTextActive: { color: colors.primaryDark },
    examDetail: { color: colors.muted, fontSize: 12, marginTop: 3 },
    subjectChip: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, marginBottom: 4 },
    subjectChipActive: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
    subjectText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
    subjectTextActive: { color: colors.primaryDark, fontWeight: '700' },
    requiredText: { color: colors.brand, fontSize: 11, fontWeight: '700', marginLeft: 6 },
    counter: { color: colors.muted, fontSize: 12, marginTop: 10 },
    retry: { paddingVertical: 10 },
    retryText: { color: colors.brand, fontWeight: '600' },
    secondaryLink: { marginTop: 18, alignItems: 'center' },
    secondaryText: { color: colors.muted, fontSize: 14 },
    successWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    successIcon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
    profileCard: { width: '100%', backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.line, marginTop: 8 },
    profileTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
    profileLine: { color: colors.textBody, fontSize: 13, lineHeight: 22 },
  });
