import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useScreenTheme } from '../theme';
import { teacherAPI, unwrapList, catalogAPI, errorText } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import { DEFAULT_DEADLINE_TIME, daysFromToday, parseDeadline, timedMinutes } from '../services/teacherDeadline';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import BackButton from '../components/BackButton';

const TITLE_MAX = 120;
const MAX_QUESTIONS = 100;
const PRACTICE_DEFAULT = 10;
const QUICK_DATES = [['Tomorrow', 1], ['In 3 days', 3], ['In a week', 7]];

export default function CreateAssignmentScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [classes, setClasses] = useState(route.params?.classes || []);
  const [classId, setClassId] = useState(route.params?.classId || '');
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('practice');
  const [questionCount, setQuestionCount] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState(DEFAULT_DEADLINE_TIME);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  // The class's own subject wins whenever the subject list has it
  const preferredSubject = useRef('');
  const subjectsRef = useRef([]);

  const classSubjectId = (id, list = classes) => {
    const found = list.find((c) => String(c._id) === String(id));
    return found?.subject ? String(idOf(found.subject)) : '';
  };

  useEffect(() => {
    if (!classes.length) {
      teacherAPI.listClasses().then((res) => {
        const list = unwrapList(res, 'classes').filter((c) => c.is_active !== false);
        setClasses(list);
        if (classId) {
          preferredSubject.current = classSubjectId(classId, list);
          if (subjectsRef.current.some((x) => String(idOf(x)) === preferredSubject.current)) setSubjectId(preferredSubject.current);
        }
      }).catch(() => {});
    } else if (classId) {
      preferredSubject.current = classSubjectId(classId);
    }
    catalogAPI.exams().then((res) => {
      const list = unwrapList(res, 'exams');
      setExams(list);
      if (list[0]) setExamId((cur) => cur || idOf(list[0]));
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!examId) { setSubjects([]); return; }
    catalogAPI.subjects(examId)
      .then((res) => {
        const list = unwrapList(res, 'subjects');
        setSubjects(list);
        subjectsRef.current = list;
        const preferred = list.find((x) => String(idOf(x)) === preferredSubject.current);
        setSubjectId(preferred ? idOf(preferred) : list[0] ? idOf(list[0]) : '');
      })
      .catch(() => setSubjects([]));
  }, [examId]);

  useEffect(() => {
    if (!subjectId) { setTopics([]); return; }
    setTopicId('');
    catalogAPI.topics(subjectId)
      .then((res) => setTopics(unwrapList(res, 'topics')))
      .catch(() => setTopics([]));
  }, [subjectId]);

  const pickClass = (id) => {
    setClassId(id);
    setErrors((e) => ({ ...e, class: '' }));
    preferredSubject.current = classSubjectId(id);
    if (preferredSubject.current && subjects.some((x) => String(idOf(x)) === preferredSubject.current)) {
      setSubjectId(preferredSubject.current);
    }
  };

  const exam = exams.find((e) => String(idOf(e)) === String(examId));
  const isTimed = mode === 'cbt';
  const defaultCount = isTimed ? Number(exam?.cbt_question_count) || PRACTICE_DEFAULT : PRACTICE_DEFAULT;
  const typedCount = Number(questionCount);
  const shownCount = questionCount && typedCount >= 1 && typedCount <= MAX_QUESTIONS ? typedCount : defaultCount;
  const minutes = isTimed ? timedMinutes(shownCount, exam) : null;
  const countHint = isTimed
    ? minutes ? `${shownCount} questions in about ${minutes} minutes, the same pace as ${nameOf(exam)}.` : ''
    : `${shownCount} questions, with the answer shown after each one. Leave it empty for ${PRACTICE_DEFAULT}.`;

  const submit = async () => {
    const next = {};
    if (!classId) next.class = 'Choose a class for this assignment.';
    if (!examId || !subjectId) next.subject = 'Pick an exam and a subject.';
    if (title.trim().length > TITLE_MAX) next.title = `Keep the title to ${TITLE_MAX} characters or fewer.`;
    if (questionCount && (!Number.isInteger(typedCount) || typedCount < 1 || typedCount > MAX_QUESTIONS)) {
      next.count = `Enter a number between 1 and ${MAX_QUESTIONS}, or leave it empty.`;
    }
    const deadline = parseDeadline(deadlineDate, deadlineTime);
    if (!deadlineDate.trim()) next.deadline = 'Choose a deadline date.';
    else if (deadline.error) next.deadline = deadline.error;
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setLoading(true);
    try {
      await teacherAPI.createAssignment(classId, {
        ...(title.trim() ? { title: title.trim() } : {}),
        exam_id: examId,
        subject_id: subjectId,
        ...(topicId ? { topic_id: topicId } : {}),
        mode,
        ...(questionCount ? { question_count: typedCount } : {}),
        deadline: deadline.date.toISOString(),
      });
      navigation.replace('TeacherClass', { classId, created: true });
    } catch (e) {
      setErrors({ server: errorText(e, 'Could not set the assignment. Please try again.') });
    } finally { setLoading(false); }
  };

  const Chip = ({ active, label, onPress, testID }) => (
    <TouchableOpacity testID={testID} style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
  const FieldError = ({ text }) => (text ? <Text style={styles.fieldError}>{text}</Text> : null);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <BackButton />
      <Text style={styles.eyebrow}>TEACHER</Text>
      <Text style={styles.title}>Create Assignment</Text>
      <Text style={styles.subtext}>Set practice or a timed test for your class. Every student gets the same questions.</Text>

      <Text style={styles.label}>Class</Text>
      <View style={styles.chipRow}>
        {classes.map((c) => <Chip key={c._id} testID={`assign-class-${c._id}`} active={String(classId) === String(c._id)} label={nameOf(c)} onPress={() => pickClass(c._id)} />)}
        {classes.length === 0 ? <Text style={styles.muted}>No classes yet. Create one first.</Text> : null}
      </View>
      <FieldError text={errors.class} />

      <Text style={styles.label}>Exam</Text>
      <View style={styles.chipRow}>
        {exams.map((e) => <Chip key={idOf(e)} active={String(examId) === String(idOf(e))} label={nameOf(e)} onPress={() => setExamId(idOf(e))} />)}
      </View>

      <Text style={styles.label}>Subject</Text>
      <View style={styles.chipRow}>
        {subjects.map((x) => <Chip key={idOf(x)} active={String(subjectId) === String(idOf(x))} label={nameOf(x)} onPress={() => setSubjectId(idOf(x))} />)}
        {examId && subjects.length === 0 ? <Text style={styles.muted}>No subjects for this exam yet.</Text> : null}
      </View>
      <FieldError text={errors.subject} />

      {topics.length ? (<>
        <Text style={styles.label}>Topic (optional)</Text>
        <View style={styles.chipRow}>
          <Chip active={!topicId} label="All topics" onPress={() => setTopicId('')} />
          {topics.map((tp) => <Chip key={idOf(tp)} active={String(topicId) === String(idOf(tp))} label={nameOf(tp)} onPress={() => setTopicId(idOf(tp))} />)}
        </View>
      </>) : null}

      <FigmaInput
        label="Title (optional)"
        value={title}
        onChangeText={setTitle}
        placeholder="Leave empty and we will name it for you"
        autoCapitalize="sentences"
        maxLength={TITLE_MAX}
        error={errors.title}
        testID="assign-title"
      />

      <Text style={styles.label}>Mode</Text>
      <View style={styles.chipRow}>
        {['practice', 'cbt'].map((m) => <Chip key={m} testID={`assign-mode-${m}`} active={mode === m} label={m === 'cbt' ? 'Timed' : 'Practice'} onPress={() => setMode(m)} />)}
      </View>

      <FigmaInput
        label="Number of questions (optional)"
        value={questionCount}
        onChangeText={(v) => setQuestionCount(v.replace(/[^\d]/g, ''))}
        placeholder={String(defaultCount)}
        keyboardType="number-pad"
        maxLength={3}
        error={errors.count}
        testID="assign-count"
      />
      {countHint ? <Text style={[styles.hint, { marginTop: -6, marginBottom: 10 }]}>{countHint}</Text> : null}

      <Text style={styles.label}>Deadline</Text>
      <View style={styles.chipRow}>
        {QUICK_DATES.map(([label, days]) => {
          const value = daysFromToday(days);
          return (
            <Chip
              key={label}
              testID={`assign-deadline-${days}`}
              active={deadlineDate === value}
              label={label}
              onPress={() => { setDeadlineDate(value); setErrors((e) => ({ ...e, deadline: '' })); }}
            />
          );
        })}
      </View>
      <View style={styles.dateRow}>
        <FigmaInput
          label="Date (YYYY-MM-DD)"
          value={deadlineDate}
          onChangeText={setDeadlineDate}
          placeholder={daysFromToday(7)}
          maxLength={10}
          style={{ flex: 3 }}
          testID="assign-deadline-date"
        />
        <FigmaInput
          label="Time (HH:MM)"
          value={deadlineTime}
          onChangeText={setDeadlineTime}
          placeholder={DEFAULT_DEADLINE_TIME}
          maxLength={5}
          style={{ flex: 2 }}
          testID="assign-deadline-time"
        />
      </View>
      <FieldError text={errors.deadline} />
      <Text style={styles.hint}>Students get the same set of questions, and an email about the assignment.</Text>

      {errors.server ? <Text style={styles.serverError}>{errors.server}</Text> : null}
      <FigmaButton title="Set Assignment" onPress={submit} loading={loading} style={{ marginTop: 12 }} testID="assign-submit" />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 13 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  dateRow: { flexDirection: 'row', gap: 10 },
  fieldError: { color: colors.danger, fontSize: 12, marginTop: -2, marginBottom: 8 },
  serverError: { color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 18, marginTop: 12 },
});
