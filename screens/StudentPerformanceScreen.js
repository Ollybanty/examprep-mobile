import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { teacherAPI, unwrapList, errorText } from '../services/api';
import { nameOf } from '../services/ui';
import { downloadResultsCsv, formatDateTime, modeLabel, plural } from '../services/teacher';
import { PageSkeleton } from '../components/Skeleton';

const PAGE_SIZE = 5;

const STATUS = {
  not_started: { label: 'Not started', tone: 'grey' },
  in_progress: { label: 'In progress', tone: 'amber' },
  completed: { label: 'Completed', tone: 'green' },
  missed: { label: 'Missed', tone: 'red' },
};

const scoreColour = (pct, colors) => (pct >= 70 ? colors.success : pct >= 50 ? colors.amberStrong : colors.danger);

// Top performer and average come from the finished work on the page being shown
function summarise(assignments) {
  const byStudent = new Map();
  const scores = [];
  assignments.forEach((a) => (a.students || []).forEach((s) => {
    if (s.status !== 'completed' || s.percentage == null) return;
    const pct = Number(s.percentage);
    scores.push(pct);
    const entry = byStudent.get(String(s._id)) || { name: s.full_name, total: 0, count: 0 };
    entry.total += pct;
    entry.count += 1;
    byStudent.set(String(s._id), entry);
  }));
  let top = null;
  byStudent.forEach((e) => {
    const avg = e.total / e.count;
    if (!top || avg > top.avg) top = { name: e.name, avg };
  });
  const average = scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : null;
  return { top, average, count: scores.length };
}

export default function StudentPerformanceScreen({ route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [classes, setClasses] = useState(route.params?.classes || []);
  const [classId, setClassId] = useState(route.params?.classId || route.params?.classes?.[0]?._id || '');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (classes.length) return;
    teacherAPI.listClasses().then((res) => {
      const list = unwrapList(res, 'classes');
      setClasses(list);
      setClassId((cur) => cur || list[0]?._id || '');
    }).catch((e) => setError(errorText(e, 'Could not load your classes.')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!classId) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    teacherAPI.results(classId, { limit: PAGE_SIZE, page })
      .then((res) => {
        if (!active) return;
        setData(res?.data?.data || null);
        const p = res?.data?.pagination || {};
        setPagination({ total: Number(p.total) || 0, pages: Math.max(1, Number(p.pages) || 1) });
      })
      .catch((e) => { if (active) { setData(null); setError(errorText(e, 'Could not load the results. Try again.')); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [classId, page]);

  const pickClass = (id) => {
    if (String(id) === String(classId)) return;
    setClassId(id);
    setPage(1);
    setData(null);
  };

  const exportCsv = async () => {
    const cls = classes.find((c) => String(c._id) === String(classId)) || data?.class;
    if (!cls?._id) return;
    setExporting(true);
    try {
      await downloadResultsCsv(cls);
    } catch (e) {
      Alert.alert('Could not export', e?.message || 'Please try again.');
    } finally { setExporting(false); }
  };

  const assignments = data?.assignments || [];
  const studentCount = Number(data?.student_count) || 0;
  const weakTopics = data?.weak_topics || [];
  const summary = summarise(assignments);
  const className = data?.class?.name || nameOf(classes.find((c) => String(c._id) === String(classId)) || 'Class');

  const Badge = ({ tone, label }) => (
    <View style={[styles.badge, styles[`badge_${tone}`]]}><Text style={[styles.badgeText, styles[`badgeText_${tone}`]]}>{label}</Text></View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>TEACHER</Text>
      <Text style={styles.title}>{data ? `Results for ${className}` : 'Results'}</Text>
      <Text style={styles.subtext}>
        {data ? `${plural(studentCount, 'student')} · ${plural(pagination.total, 'assignment')}` : 'See how each student did on every assignment.'}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
        {classes.map((c) => {
          const active = String(classId) === String(c._id);
          return (
            <TouchableOpacity key={c._id} testID={`results-class-${c._id}`} style={[styles.chip, active && styles.chipActive]} onPress={() => pickClass(c._id)}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{nameOf(c)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity testID="results-export-csv" style={[styles.chip, styles.exportChip]} onPress={exportCsv} disabled={!classId || exporting}>
        <Ionicons name="download-outline" size={16} color={colors.primaryDark} />
        <Text style={[styles.chipText, styles.chipTextActive]}>{exporting ? 'Downloading…' : 'Download CSV'}</Text>
      </TouchableOpacity>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!classId && !classes.length ? (
        <View style={styles.empty}><Text style={styles.emptyText}>No classes yet. Create a class to see results here.</Text></View>
      ) : null}

      {loading && !data ? <PageSkeleton heading={false} stats={4} rows={4} style={{ marginTop: 12 }} /> : null}

      {data ? (
        <>
          {summary.count ? (
            <View style={styles.topRow}>
              <View style={styles.topCard}>
                <Text style={styles.topLabel}>Top performer</Text>
                <Text style={styles.topName} numberOfLines={1}>{summary.top?.name || 'Student'}</Text>
                <Text style={[styles.topScore, { color: scoreColour(summary.top?.avg ?? 0, colors) }]}>{Math.round(summary.top?.avg ?? 0)}%</Text>
              </View>
              <View style={styles.topCard}>
                <Text style={styles.topLabel}>Class average</Text>
                <Text style={styles.topName}>{summary.average != null ? `${summary.average}%` : '-'}</Text>
                <Text style={styles.topMeta}>From {plural(summary.count, 'finished attempt')} shown</Text>
              </View>
            </View>
          ) : null}

          <View style={styles.weakBox}>
            <Text style={styles.sectionSmall}>Weak topics</Text>
            {weakTopics.length === 0 ? (
              <Text style={styles.muted}>No weak topics yet. They show once students have answered enough questions.</Text>
            ) : weakTopics.map((w, i) => (
              <View key={w.topic?._id || i} style={styles.weakRow}>
                <Text style={styles.weakName} numberOfLines={2}>
                  {w.topic?.name || 'Topic'}{w.subject?.name ? <Text style={styles.muted}>  {w.subject.name}</Text> : null}
                </Text>
                <Text style={styles.weakCount}>{w.weak_count} of {studentCount} students weak</Text>
              </View>
            ))}
          </View>

          {assignments.length === 0 ? (
            <View style={styles.empty}><Ionicons name="bar-chart-outline" size={34} color={colors.primaryMid} /><Text style={styles.emptyTitle}>No assignments yet</Text><Text style={styles.emptyText}>Set an assignment for this class and the results will show here.</Text></View>
          ) : assignments.map((a) => (
            <View key={a._id} style={styles.card} testID={`results-assignment-${a._id}`}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{a.title}</Text>
                <Badge tone={a.mode === 'cbt' ? 'blue' : 'grey'} label={modeLabel(a.mode)} />
              </View>
              <Text style={styles.cardMeta}>
                {nameOf(a.subject)}{a.topic ? ` · ${a.topic.name}` : ''} · {plural(a.question_count, 'question')} · Due {formatDateTime(a.deadline)}
              </Text>
              <View style={styles.figures}>
                <View style={styles.figure}>
                  <Text style={styles.figureValue}>{a.completed_count}/{a.student_count}</Text>
                  <Text style={styles.figureLabel}>Completed</Text>
                </View>
                <View style={styles.figure}>
                  <Text style={styles.figureValue}>{a.average_percentage == null ? '-' : `${Math.round(a.average_percentage)}%`}</Text>
                  <Text style={styles.figureLabel}>Average</Text>
                </View>
              </View>

              {(a.students || []).length === 0 ? (
                <Text style={styles.muted}>No students in this class yet.</Text>
              ) : a.students.map((s) => {
                const done = s.status === 'completed';
                const status = STATUS[s.status] || { label: s.status, tone: 'grey' };
                return (
                  <View key={s._id} style={styles.studentRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentName}>{s.full_name}</Text>
                      {done ? <Text style={styles.muted}>Submitted {formatDateTime(s.submitted_at)}</Text> : null}
                    </View>
                    <Badge tone={status.tone} label={status.label} />
                    <View style={styles.scoreBox}>
                      <Text style={styles.raw}>{done ? `${s.raw_score}/${s.total_questions}` : '-'}</Text>
                      {done ? <Text style={[styles.pct, { color: scoreColour(Number(s.percentage), colors) }]}>{Math.round(s.percentage)}%</Text> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}

          {pagination.pages > 1 ? (
            <View style={styles.pager}>
              <TouchableOpacity testID="results-prev" style={[styles.pageBtn, page <= 1 && styles.pageBtnOff]} disabled={page <= 1 || loading} onPress={() => setPage(page - 1)}>
                <Ionicons name="chevron-back" size={16} color={colors.primaryDark} />
                <Text style={styles.pageBtnText}>Previous</Text>
              </TouchableOpacity>
              <Text style={styles.pageText}>{loading ? 'Loading…' : `Page ${page} of ${pagination.pages}`}</Text>
              <TouchableOpacity testID="results-next" style={[styles.pageBtn, page >= pagination.pages && styles.pageBtnOff]} disabled={page >= pagination.pages || loading} onPress={() => setPage(page + 1)}>
                <Text style={styles.pageBtnText}>Next</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.primaryDark} />
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 28, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  exportChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderColor: colors.brand, marginBottom: 14 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12, fontSize: 13, marginBottom: 12 },
  muted: { color: colors.muted, fontSize: 12 },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
  topRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  topCard: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.lineSoft },
  topLabel: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  topName: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginTop: 6 },
  topScore: { fontSize: 22, fontWeight: '700', marginTop: 2 },
  topMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  weakBox: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 14, gap: 8 },
  sectionSmall: { color: colors.primaryDark, fontSize: 15, fontWeight: '700' },
  weakRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  weakName: { flex: 1, color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  weakCount: { color: colors.textBody, fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  figures: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 6 },
  figure: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  figureValue: { color: colors.primaryDark, fontSize: 20, fontWeight: '800' },
  figureLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  studentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  studentName: { color: colors.primaryDark, fontSize: 14, fontWeight: '600' },
  scoreBox: { width: 62, alignItems: 'flex-end' },
  raw: { color: colors.textBody, fontSize: 13, fontWeight: '600' },
  pct: { fontSize: 13, fontWeight: '800' },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  badge_grey: { backgroundColor: colors.surfaceSoft },
  badge_amber: { backgroundColor: colors.amberSoft },
  badge_green: { backgroundColor: colors.successSoft },
  badge_red: { backgroundColor: colors.dangerSoft },
  badge_blue: { backgroundColor: colors.primarySoft },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeText_grey: { color: colors.muted },
  badgeText_amber: { color: colors.amberStrong },
  badgeText_green: { color: colors.successDeep },
  badgeText_red: { color: colors.danger },
  badgeText_blue: { color: colors.brand },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  pageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  pageBtnOff: { opacity: 0.4 },
  pageBtnText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  pageText: { color: colors.muted, fontSize: 13 },
});
