import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenTheme } from '../theme';
import { teacherAPI, unwrapList } from '../services/api';
import { nameOf } from '../services/ui';
import { formatDateTime, modeLabel, plural, serverMessage, shareJoinCode } from '../services/teacher';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

const STUDENT_PAGE = 20;
const ASSIGNMENT_PAGE = 20;

export default function TeacherClassScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const classId = route.params?.classId || route.params?.classItem?._id;
  const [cls, setCls] = useState(route.params?.classItem || null);
  const [students, setStudents] = useState([]);
  const [studentTotal, setStudentTotal] = useState(0);
  const [studentPage, setStudentPage] = useState(1);
  const [assignments, setAssignments] = useState([]);
  const [assignmentTotal, setAssignmentTotal] = useState(0);
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [loadingMoreAssignments, setLoadingMoreAssignments] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    if (!classId) return undefined;
    let active = true;
    (async () => {
      try {
        const [list, s, a] = await Promise.all([
          teacherAPI.listClasses(),
          teacherAPI.classStudents(classId, { limit: STUDENT_PAGE, page: 1 }),
          teacherAPI.assignments(classId, { limit: ASSIGNMENT_PAGE, page: 1 }),
        ]);
        if (!active) return;
        const found = unwrapList(list, 'classes').find((c) => String(c._id) === String(classId));
        if (!found) { setError('This class was not found.'); return; }
        setCls(found);
        setStudents(unwrapList(s, 'students'));
        setStudentTotal(s?.data?.pagination?.total ?? 0);
        setStudentPage(1);
        const firstAssignments = unwrapList(a, 'assignments');
        setAssignments(firstAssignments);
        setAssignmentTotal(a?.data?.pagination?.total ?? firstAssignments.length);
        setAssignmentPage(1);
        setError('');
      } catch (err) {
        if (active) setError(serverMessage(err, 'Could not load this class. Try again.'));
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [classId]));

  const loadMoreStudents = async () => {
    setLoadingMore(true);
    try {
      const res = await teacherAPI.classStudents(classId, { limit: STUDENT_PAGE, page: studentPage + 1 });
      setStudents((current) => [...current, ...unwrapList(res, 'students')]);
      setStudentPage(studentPage + 1);
    } catch (err) {
      setError(serverMessage(err, 'Could not load more students. Try again.'));
    } finally { setLoadingMore(false); }
  };

  const loadMoreAssignments = async () => {
    setLoadingMoreAssignments(true);
    try {
      const res = await teacherAPI.assignments(classId, { limit: ASSIGNMENT_PAGE, page: assignmentPage + 1 });
      const more = unwrapList(res, 'assignments');
      // Skip any that moved pages because a new assignment was set meanwhile
      setAssignments((current) => [...current, ...more.filter((m) => !current.some((c) => String(c._id) === String(m._id)))]);
      setAssignmentTotal(res?.data?.pagination?.total ?? assignmentTotal);
      setAssignmentPage(assignmentPage + 1);
    } catch (err) {
      setError(serverMessage(err, 'Could not load more assignments. Try again.'));
    } finally { setLoadingMoreAssignments(false); }
  };

  if (loading && !cls) return <View style={styles.container}><BackButton /><PageSkeleton stats={2} rows={3} /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>CLASS</Text>
      <Text style={styles.title}>{cls?.name || 'Class'}</Text>
      <Text style={styles.subtext}>{cls?.subject ? nameOf(cls.subject) : 'All subjects'} · {plural(studentTotal, 'student')}</Text>
      {route.params?.created ? <Text testID="class-created-banner" style={styles.success}>Assignment set. Your students have been emailed.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {cls?.join_code ? (
        <View style={styles.codeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeLabel}>Join code</Text>
            <Text style={styles.code}>{cls.join_code}</Text>
          </View>
          <TouchableOpacity style={styles.shareBtn} onPress={() => shareJoinCode(cls)}>
            <Ionicons name="share-outline" size={18} color={colors.brand} />
            <Text style={styles.shareText}>Share</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.actions}>
        <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('CreateAssignment', { classId })}><Ionicons name="add-circle-outline" size={20} color={colors.brand} /><Text style={styles.actionText}>Set assignment</Text></TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('StudentPerformance', { classId })}><Ionicons name="bar-chart-outline" size={20} color={colors.brand} /><Text style={styles.actionText}>View results</Text></TouchableOpacity>
      </View>

      <Text style={styles.section}>Assignments{assignmentTotal ? ` (${assignmentTotal})` : ''}</Text>
      {loading ? <PageSkeleton heading={false} rows={2} /> : assignments.length === 0 ? <Text style={styles.muted}>No assignments yet.</Text> : assignments.map((a) => (
        <View key={a._id} style={styles.card}>
          <View style={styles.cardTop}>
            <Text style={[styles.cardTitle, { flex: 1 }]}>{a.title}</Text>
            <View style={[styles.badge, a.is_open ? styles.badgeOpen : styles.badgeClosed]}><Text style={styles.badgeText}>{a.is_open ? 'Open' : 'Closed'}</Text></View>
          </View>
          <Text style={styles.cardMeta}>
            {modeLabel(a.mode)} · {nameOf(a.subject)}{a.topic ? ` · ${nameOf(a.topic)}` : ''} · {a.question_count} questions{a.duration_minutes ? ` · ${a.duration_minutes} minutes` : ''}
          </Text>
          <Text style={styles.cardMeta}>Due {formatDateTime(a.deadline)}</Text>
          <Text style={styles.doneText}>{a.completed_count} of {a.student_count} done</Text>
        </View>
      ))}

      {!loading && assignments.length < assignmentTotal ? (
        <TouchableOpacity testID="class-assignments-more" style={styles.more} onPress={loadMoreAssignments} disabled={loadingMoreAssignments}>
          {loadingMoreAssignments ? <ActivityIndicator color={colors.brand} /> : <Text style={styles.moreText}>Show more assignments</Text>}
        </TouchableOpacity>
      ) : null}

      <Text style={styles.section}>Students</Text>
      {loading ? null : students.length === 0 ? <Text style={styles.muted}>No students yet. Share the join code with your class.</Text> : students.map((s, i) => (
        <View key={s._id} style={styles.studentRow}>
          <Text style={styles.studentName}>{i + 1}. {s.full_name}</Text>
          <Text style={styles.muted}>Joined {new Date(s.joined_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
        </View>
      ))}
      {students.length < studentTotal ? (
        <TouchableOpacity testID="class-students-more" style={styles.more} onPress={loadMoreStudents} disabled={loadingMore}>
          {loadingMore ? <ActivityIndicator color={colors.brand} /> : <Text style={styles.moreText}>Show more students</Text>}
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 14 },
  success: { color: colors.successDeep, backgroundColor: colors.successSoft, borderRadius: 12, padding: 12, fontSize: 13, marginBottom: 12 },
  error: { color: colors.danger, fontSize: 13, marginBottom: 12 },
  codeRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  codeLabel: { color: colors.muted, fontSize: 12 },
  code: { color: colors.primaryDark, fontSize: 22, fontWeight: '800', letterSpacing: 3, marginTop: 2 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.primarySoft },
  shareText: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.lineSoft },
  actionText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', flex: 1 },
  section: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginTop: 14, marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4 },
  doneText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', marginTop: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeOpen: { backgroundColor: colors.successSoft },
  badgeClosed: { backgroundColor: colors.surfaceAlt },
  badgeText: { color: colors.primaryDark, fontSize: 11, fontWeight: '700' },
  studentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  studentName: { color: colors.primaryDark, fontSize: 14, fontWeight: '600' },
  more: { alignItems: 'center', paddingVertical: 14 },
  moreText: { color: colors.brand, fontSize: 14, fontWeight: '700' },
});
