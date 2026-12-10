import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useScreenTheme } from '../theme';
import { classesAPI, errorText, unwrapList } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import { notifyNewAssignment } from '../services/notifications';
import { formatDateTime } from '../services/teacher';
import { pagesOf } from '../services/studentStats';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

const SEEN_KEY = 'seen_assignments';
const PAGE_SIZE = 10;

const BADGES = {
  completed: { label: 'Done', done: true },
  in_progress: { label: 'In progress', done: false },
  missed: { label: 'Missed', done: false },
  not_started: { label: 'To do', done: false },
};

export default function ClassScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const cls = route.params?.class;
  const classId = cls?._id;
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');

  const fetchPage = useCallback(async (n) => {
    const res = await classesAPI.assignments(classId, { page: n, limit: PAGE_SIZE });
    const info = pagesOf(res?.data?.pagination, PAGE_SIZE);
    setPage(n);
    setPages(info.pages);
    setTotal(info.total);
    return unwrapList(res, 'assignments');
  }, [classId]);

  const showMore = async () => {
    setLoadingMore(true);
    try {
      const list = await fetchPage(page + 1);
      setAssignments((prev) => [...prev, ...list.filter((a) => !prev.some((p) => p._id === a._id))]);
    } catch (err) {
      setError(errorText(err, 'Could not load more assignments.'));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!classId) { setLoading(false); return; }
    let active = true;
    (async () => {
      try {
        const list = await fetchPage(1);
        if (!active) return;
        setAssignments(list);
        const seenRaw = await AsyncStorage.getItem(SEEN_KEY);
        const seen = seenRaw ? JSON.parse(seenRaw) : [];
        const fresh = list.filter((a) => !seen.includes(String(a._id)));
        if (fresh.length > 0) {
          await notifyNewAssignment(nameOf(cls), nameOf(fresh[0].subject), nameOf(fresh[0].topic || 'Mixed topics'));
          await AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map((a) => String(a._id))]));
        }
      } catch (err) {
        if (active) { setAssignments([]); setError(errorText(err, 'Could not load assignments.')); }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [classId, fetchPage]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>CLASS</Text>
      <Text style={styles.title}>{nameOf(cls)}</Text>
      <Text style={styles.subtext}>
        {cls?.subject ? `${nameOf(cls.subject)} · ` : ''}{cls?.teacher?.full_name ? `Teacher: ${cls.teacher.full_name}` : 'Class'}
      </Text>

      <Text style={styles.sectionTitle}>Assignments{total ? ` (${total})` : ''}</Text>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {loading ? (
        <PageSkeleton heading={false} rows={3} />
      ) : assignments.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="document-text-outline" size={34} color={colors.primaryMid} />
          <Text style={styles.emptyTitle}>No assignments yet</Text>
          <Text style={styles.emptyText}>Your teacher will add them here.</Text>
        </View>
      ) : (
        assignments.map((assignment) => {
          const progress = assignment.my_progress || { status: 'not_started' };
          const status = progress.status === 'not_started' && !assignment.is_open ? 'missed' : progress.status;
          const badge = BADGES[status] || BADGES.not_started;
          const canStart = assignment.is_open && (status === 'not_started' || status === 'in_progress');
          return (
          <View key={assignment._id} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{assignment.title || 'Practice assignment'}</Text>
                <Text style={styles.cardMeta}>
                  {[
                    assignment.mode === 'cbt' ? 'Timed' : 'Practice',
                    nameOf(assignment.subject),
                    assignment.topic ? nameOf(assignment.topic) : 'Mixed topics',
                    `${assignment.question_count} questions`,
                    assignment.mode === 'cbt' && assignment.duration_minutes ? `${assignment.duration_minutes} minutes` : null,
                  ].filter(Boolean).join(' · ')}
                </Text>
                <Text style={styles.cardMeta}>
                  {assignment.is_open ? 'Due' : 'Closed'} {formatDateTime(assignment.deadline)}
                  {status === 'completed' && progress.percentage != null ? ` · Score ${progress.percentage}%` : ''}
                </Text>
              </View>
              <View style={[styles.badge, badge.done ? styles.badgeDone : styles.badgePending]}>
                <Text style={[styles.badgeText, badge.done ? styles.badgeTextDone : styles.badgeTextPending]}>{badge.label}</Text>
              </View>
            </View>
            {status === 'completed' && progress.session_id ? (
              <TouchableOpacity style={[styles.startButton, styles.resultButton]} activeOpacity={0.85} onPress={() => navigation.navigate('Result', { sessionId: progress.session_id })}>
                <Text style={[styles.startButtonText, styles.resultButtonText]}>See result</Text>
              </TouchableOpacity>
            ) : null}
            {canStart ? (
              <TouchableOpacity
                style={styles.startButton}
                activeOpacity={0.85}
                onPress={() => {
                  // Starting again returns the attempt already running, so this also resumes
                  const examId = idOf(assignment.exam);
                  const subjectId = idOf(assignment.subject);
                  if (assignment.mode === 'cbt') {
                    navigation.navigate('CBT', { assignmentId: assignment._id, examId, subjectId });
                    return;
                  }
                  navigation.navigate('Practice', { assignmentId: assignment._id, examId, subjectId, subjectName: nameOf(assignment.subject), questionCount: assignment.question_count });
                }}
              >
                <Text style={styles.startButtonText}>{status === 'in_progress' ? 'Continue' : 'Start now'}</Text>
                <Ionicons name="arrow-forward" size={16} color={colors.white} />
              </TouchableOpacity>
            ) : null}
          </View>
          );
        })
      )}
      {!loading && page < pages ? (
        <TouchableOpacity style={styles.moreBtn} onPress={showMore} disabled={loadingMore} testID="class-show-more">
          {loadingMore ? <ActivityIndicator color={colors.brand} /> : <Text style={styles.moreText}>Show more</Text>}
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginBottom: 10 },
  loader: { marginTop: 30 },
  errorText: { color: colors.danger, fontSize: 13, marginBottom: 10 },
  moreBtn: { alignItems: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, marginTop: 4 },
  moreText: { color: colors.brand, fontWeight: '700' },
  emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  emptyText: { color: colors.muted, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 18 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeDone: { backgroundColor: colors.successSoft },
  badgePending: { backgroundColor: colors.amberSoft },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeTextDone: { color: colors.successDeep },
  badgeTextPending: { color: colors.amberStrong },
  startButton: { backgroundColor: colors.navy, borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', marginTop: 14, flexDirection: 'row', gap: 8 },
  startButtonText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  resultButton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  resultButtonText: { color: colors.primaryDark },
});
