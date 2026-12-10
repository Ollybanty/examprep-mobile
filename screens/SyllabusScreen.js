import React, { useContext, useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { catalogAPI, unwrapList } from '../services/api';
import { examIdOf, idOf, nameOf } from '../services/ui';
import { AuthContext } from '../App';
import BackButton from '../components/BackButton';
import { Skeleton, Bone, PageSkeleton } from '../components/Skeleton';

export default function SyllabusScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);
  const [subjects, setSubjects] = useState([]);
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [open, setOpen] = useState(null);
  const [loading, setLoading] = useState(true);
  const [examName, setExamName] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const exams = unwrapList(await catalogAPI.exams(), 'exams');
        const examId = examIdOf(user) || exams[0]?._id;
        if (!examId) { if (active) setSubjects([]); return; }
        const subs = unwrapList(await catalogAPI.subjects(examId), 'subjects');
        const exam = exams.find((item) => String(item._id) === String(examId));
        if (active) { setSubjects(subs); setExamName(exam?.name || exam?.code || ''); }
      } catch (_) {
        if (active) setSubjects([]);
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  const toggle = async (subject) => {
    const sid = idOf(subject);
    if (open === sid) { setOpen(null); return; }
    setOpen(sid);
    if (topicsBySubject[sid]) return;
    try {
      const topics = unwrapList(await catalogAPI.topics(sid), 'topics');
      setTopicsBySubject((m) => ({ ...m, [sid]: topics }));
    } catch (_) {
      setTopicsBySubject((m) => ({ ...m, [sid]: [] }));
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>SYLLABUS</Text>
      <Text style={styles.title}>Syllabus</Text>
      <Text style={styles.subtext}>{examName ? `Subjects and topics for ${examName}.` : 'Browse subjects and topics to guide your study.'}</Text>
      <TouchableOpacity style={styles.bankRow} onPress={() => navigation.navigate('QuestionBank')} activeOpacity={0.85} testID="syllabus-question-bank">
        <Ionicons name="library-outline" size={20} color={colors.brand} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Question bank</Text>
          <Text style={styles.bankText}>Browse questions by subject, topic and year</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>
      {loading ? <PageSkeleton heading={false} cards={4} style={{ marginTop: 12 }} /> : subjects.map((subject) => {
        const sid = idOf(subject);
        const isOpen = open === sid;
        const topics = topicsBySubject[sid];
        return (
          <View key={sid} style={styles.card}>
            <TouchableOpacity style={styles.cardHead} onPress={() => toggle(subject)} activeOpacity={0.85}>
              <Text style={styles.cardTitle}>{nameOf(subject)}</Text>
              <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.brand} />
            </TouchableOpacity>
            {isOpen ? (
              <View style={styles.topics}>
                {!topics ? <Skeleton>{[0, 1, 2].map((i) => <Bone key={i} width={i === 2 ? '55%' : '80%'} height={13} style={{ marginVertical: 8 }} />)}</Skeleton> : topics.length === 0 ? <Text style={styles.muted}>No topics found.</Text> : topics.map((topic) => (
                  <TouchableOpacity key={topic._id} style={styles.topicRow} onPress={() => navigation.navigate('Practice', { examId: examIdOf(user), subjectId: sid, topicId: topic._id, subjectName: nameOf(subject), topicName: nameOf(topic) })}>
                    <Text style={styles.topicName}>{nameOf(topic)}</Text>
                    <Ionicons name="arrow-forward" size={16} color={colors.muted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, marginBottom: 10, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  cardTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', flex: 1 },
  topics: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 16, paddingVertical: 8 },
  topicRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0F3F8' },
  topicName: { color: colors.textBody, fontSize: 14, flex: 1, paddingRight: 10 },
  bankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.primarySoft, marginBottom: 14 },
  bankText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  muted: { color: colors.muted, paddingVertical: 10 },
});
