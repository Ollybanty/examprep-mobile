import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useScreenTheme } from '../theme';
import { teacherAPI, unwrapList, catalogAPI } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';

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
  const [questionCount, setQuestionCount] = useState('10');
  const [deadline, setDeadline] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!classes.length) {
      teacherAPI.listClasses().then((res) => setClasses(unwrapList(res, 'classes'))).catch(() => {});
    }
    catalogAPI.exams().then((res) => {
      const list = unwrapList(res, 'exams');
      setExams(list);
      if (list[0]) setExamId((cur) => cur || idOf(list[0]));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!examId) { setSubjects([]); return; }
    catalogAPI.subjects(examId)
      .then((res) => { const list = unwrapList(res, 'subjects'); setSubjects(list); setSubjectId(list[0] ? idOf(list[0]) : ''); })
      .catch(() => setSubjects([]));
  }, [examId]);

  useEffect(() => {
    if (!subjectId) { setTopics([]); return; }
    setTopicId('');
    catalogAPI.topics(subjectId)
      .then((res) => setTopics(unwrapList(res, 'topics')))
      .catch(() => setTopics([]));
  }, [subjectId]);

  const submit = async () => {
    if (!classId) return Alert.alert('Choose class', 'Select a class for this assignment.');
    if (!examId || !subjectId) return Alert.alert('Exam and subject', 'Pick an exam and a subject for this assignment.');
    if (!title.trim()) return Alert.alert('Title required', 'Enter an assignment title.');
    const count = Number(questionCount);
    if (!Number.isInteger(count) || count < 1 || count > 100) return Alert.alert('Question count', 'Enter a number between 1 and 100.');
    // A date on its own means the end of that day on the phone, not midnight UTC
    const parts = deadline.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const due = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 23, 59) : null;
    if (!due || due.getDate() !== Number(parts[3]) || due.getTime() <= Date.now()) {
      return Alert.alert('Deadline', 'Enter a future deadline date (YYYY-MM-DD).');
    }
    setLoading(true);
    try {
      await teacherAPI.createAssignment(classId, {
        title: title.trim(),
        exam_id: examId,
        subject_id: subjectId,
        ...(topicId ? { topic_id: topicId } : {}),
        mode,
        question_count: count,
        deadline: due.toISOString(),
      });
      Alert.alert('Assignment created', 'Your assignment has been set. Students have been emailed.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert('Could not create assignment', e?.response?.data?.error?.message || 'Please try again.');
    } finally { setLoading(false); }
  };

  const Chip = ({ active, label, onPress }) => (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>TEACHER</Text>
      <Text style={styles.title}>Create Assignment</Text>
      <Text style={styles.subtext}>Set practice or mock work for your class. Every student gets the same questions.</Text>

      <Text style={styles.label}>Class</Text>
      <View style={styles.chipRow}>
        {classes.map((c) => <Chip key={c._id} active={String(classId) === String(c._id)} label={nameOf(c)} onPress={() => setClassId(c._id)} />)}
        {classes.length === 0 ? <Text style={styles.muted}>No classes yet — create one first.</Text> : null}
      </View>

      <Text style={styles.label}>Exam</Text>
      <View style={styles.chipRow}>
        {exams.map((e) => <Chip key={idOf(e)} active={String(examId) === String(idOf(e))} label={nameOf(e)} onPress={() => setExamId(idOf(e))} />)}
      </View>

      <Text style={styles.label}>Subject</Text>
      <View style={styles.chipRow}>
        {subjects.map((s) => <Chip key={idOf(s)} active={String(subjectId) === String(idOf(s))} label={nameOf(s)} onPress={() => setSubjectId(idOf(s))} />)}
        {examId && subjects.length === 0 ? <Text style={styles.muted}>No subjects for this exam yet.</Text> : null}
      </View>

      {topics.length ? (<>
        <Text style={styles.label}>Topic (optional)</Text>
        <View style={styles.chipRow}>
          <Chip active={!topicId} label="All topics" onPress={() => setTopicId('')} />
          {topics.map((tp) => <Chip key={idOf(tp)} active={String(topicId) === String(idOf(tp))} label={nameOf(tp)} onPress={() => setTopicId(idOf(tp))} />)}
        </View>
      </>) : null}

      <FigmaInput label="Assignment title" value={title} onChangeText={setTitle} placeholder="e.g. Week 3 algebra" autoCapitalize="words" />

      <Text style={styles.label}>Mode</Text>
      <View style={styles.chipRow}>
        {['practice', 'cbt'].map((m) => <Chip key={m} active={mode === m} label={m === 'cbt' ? 'CBT mock' : 'Practice'} onPress={() => setMode(m)} />)}
      </View>

      <FigmaInput label="Question count" value={questionCount} onChangeText={(v) => setQuestionCount(v.replace(/[^\d]/g, ''))} placeholder="10" keyboardType="number-pad" />
      <FigmaInput label="Deadline (YYYY-MM-DD)" value={deadline} onChangeText={setDeadline} placeholder="2026-12-31" />
      <Text style={styles.hint}>Students get the same set of questions, and an email about the assignment.</Text>

      <FigmaButton title="Create Assignment" onPress={submit} loading={loading} style={{ marginTop: 10 }} />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 13 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
});
