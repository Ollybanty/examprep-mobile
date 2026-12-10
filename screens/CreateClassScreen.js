import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useScreenTheme } from '../theme';
import { teacherAPI, catalogAPI, unwrapList } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import { shareJoinCode } from '../services/teacher';

export default function CreateClassScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [name, setName] = useState('');
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    catalogAPI.exams().then((res) => {
      const list = unwrapList(res, 'exams');
      setExams(list);
      if (list[0]) setExamId(idOf(list[0]));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!examId) { setSubjects([]); return; }
    catalogAPI.subjects(examId)
      .then((res) => { setSubjects(unwrapList(res, 'subjects')); setSubjectId(''); })
      .catch(() => setSubjects([]));
  }, [examId]);

  const submit = async () => {
    if (!name.trim()) return Alert.alert('Class name required', 'Enter a class name.');
    setLoading(true);
    try {
      const res = await teacherAPI.createClass({ name: name.trim(), ...(subjectId ? { subject_id: subjectId } : {}) });
      const cls = res?.data?.data?.class || res?.data?.data || {};
      setCreated(cls);
    } catch (e) {
      Alert.alert('Could not create class', e?.response?.data?.error?.message || 'Please try again.');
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
      <Text style={styles.title}>Create Class</Text>
      <Text style={styles.subtext}>Your students join with the 6-character code you share with them.</Text>

      <FigmaInput label="Class name" value={name} onChangeText={setName} placeholder="e.g. SS3 Physics" autoCapitalize="words" />

      <Text style={styles.label}>Exam (optional subject)</Text>
      <View style={styles.chipRow}>
        {exams.map((e) => <Chip key={idOf(e)} active={String(examId) === String(idOf(e))} label={nameOf(e)} onPress={() => setExamId(idOf(e))} />)}
      </View>

      <Text style={styles.label}>Subject (optional)</Text>
      <View style={styles.chipRow}>
        <Chip active={!subjectId} label="No subject" onPress={() => setSubjectId('')} />
        {subjects.map((s) => <Chip key={idOf(s)} active={String(subjectId) === String(idOf(s))} label={nameOf(s)} onPress={() => setSubjectId(idOf(s))} />)}
      </View>

      {created ? (
        <View style={styles.createdCard}>
          <Text style={styles.createdTitle}>Class created</Text>
          <Text style={styles.createdMeta}>Join code: {created.join_code || '—'}</Text>
          <FigmaButton title="Share join code" onPress={() => shareJoinCode(created)} style={{ marginTop: 12 }} />
          <FigmaButton title="Done" onPress={() => navigation.goBack()} style={{ marginTop: 10 }} />
        </View>
      ) : (
        <FigmaButton title="Create Class" onPress={submit} loading={loading} style={{ marginTop: 10 }} />
      )}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  createdCard: { backgroundColor: colors.primarySoft, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.lineSoft, marginTop: 14 },
  createdTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
  createdMeta: { color: colors.textBody, fontSize: 14, marginTop: 4, fontWeight: '600' },
});
