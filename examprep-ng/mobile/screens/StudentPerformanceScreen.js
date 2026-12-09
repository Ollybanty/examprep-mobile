import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { teacherAPI, unwrapList } from '../services/api';
import { nameOf } from '../services/ui';
import { downloadResultsCsv } from '../services/teacher';

export default function StudentPerformanceScreen({ route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [classes, setClasses] = useState(route.params?.classes || []);
  const [classId, setClassId] = useState(route.params?.classes?.[0]?._id || '');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (classes.length) return;
    teacherAPI.listClasses().then((res) => { const list = unwrapList(res, 'classes'); setClasses(list); if (list[0]?._id) setClassId(list[0]._id); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!classId) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        // The server groups results by assignment, so list each finished student under its assignment
        const res = await teacherAPI.results(classId, { limit: 100 });
        const list = (res?.data?.data?.assignments || []).flatMap((a) => (a.students || [])
          .filter((s) => s.status === 'completed')
          .map((s) => ({ _id: `${a._id}-${s._id}`, full_name: s.full_name, title: a.title, percentage: s.percentage })));
        if (active) setResults(list);
      }
      catch (_) { if (active) setResults([]); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [classId]);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    const cls = classes.find((c) => String(c._id) === String(classId));
    if (!cls) return;
    setExporting(true);
    try {
      await downloadResultsCsv(cls);
    } catch (e) {
      Alert.alert('Could not export', e?.message || 'Please try again.');
    } finally { setExporting(false); }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>TEACHER</Text>
      <Text style={styles.title}>Student Performance</Text>
      <Text style={styles.subtext}>View class results and track progress.</Text>

      <TouchableOpacity style={[styles.chip, styles.exportChip]} onPress={exportCsv} disabled={!classId || exporting}>
        <Text style={[styles.chipText, styles.chipTextActive]}>{exporting ? 'Exporting…' : 'Export results CSV'}</Text>
      </TouchableOpacity>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16, marginTop: 10 }}>
        {classes.map((c) => {
          const active = String(classId) === String(c._id);
          return <TouchableOpacity key={c._id} style={[styles.chip, active && styles.chipActive]} onPress={() => setClassId(c._id)}><Text style={[styles.chipText, active && styles.chipTextActive]}>{nameOf(c)}</Text></TouchableOpacity>;
        })}
      </ScrollView>

      {!loading && results.length ? (() => {
        const scored = results.filter((r) => r.percentage != null);
        const top = scored.reduce((best, r) => (Number(r.percentage) > Number(best?.percentage ?? -1) ? r : best), null);
        const avg = scored.length ? Math.round(scored.reduce((a, r) => a + Number(r.percentage || 0), 0) / scored.length) : null;
        return (
          <View style={styles.topRow}>
            <View style={styles.topCard}>
              <Text style={styles.topLabel}>Top performer</Text>
              <Text style={styles.topName}>{top ? (top.student?.full_name || top.student_name || top.full_name || 'Student') : '—'}</Text>
              <Text style={styles.topScore}>{top ? `${top.percentage}%` : '—'}</Text>
            </View>
            <View style={styles.topCard}>
              <Text style={styles.topLabel}>Class average</Text>
              <Text style={styles.topName}>{avg != null ? `${avg}%` : '—'}</Text>
              <Text style={styles.topMeta}>{results.length} result{results.length === 1 ? '' : 's'}</Text>
            </View>
          </View>
        );
      })() : null}

      {loading ? <ActivityIndicator color={colors.brand} /> : results.length === 0 ? (
        <View style={styles.empty}><Ionicons name="bar-chart-outline" size={34} color={colors.primaryMid} /><Text style={styles.emptyTitle}>No results yet</Text><Text style={styles.emptyText}>Student results will appear here after assignments/sessions.</Text></View>
      ) : results.map((r, i) => (
        <View key={r._id || i} style={styles.card}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{r.student?.full_name || r.student_name || r.full_name || 'Student'}</Text>
            <Text style={styles.cardMeta}>{r.assignment?.title || r.title || 'Assignment'} · {r.percentage != null ? `${r.percentage}%` : '—'}</Text>
          </View>
          <Text style={[styles.score, { color: (Number(r.percentage) || 0) >= 50 ? colors.success : colors.danger }]}>{r.percentage != null ? `${r.percentage}%` : '—'}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  exportChip: { alignSelf: 'flex-start', backgroundColor: colors.primarySoft, borderColor: colors.brand },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  emptyText: { color: colors.muted, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: '700' },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4 },
  score: { fontSize: 18, fontWeight: '700' },
  topRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  topCard: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.lineSoft },
  topLabel: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  topName: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginTop: 6 },
  topScore: { color: colors.successDeep, fontSize: 22, fontWeight: '700', marginTop: 2 },
  topMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
