import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { analyticsAPI, unwrap } from '../services/api';
import { averageScore, fetchHistory } from '../services/history';
import { nameOf } from '../services/ui';
import BackButton from '../components/BackButton';

export default function ProgressScreen() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [loading, setLoading] = useState(true);
  const [mastery, setMastery] = useState({ subjects: [] });
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [m, h] = await Promise.all([analyticsAPI.mastery().catch(() => null), fetchHistory().catch(() => null)]);
        if (!active) return;
        setMastery((m ? unwrap(m) : null) || { subjects: [] });
        setHistory(h ? h.sessions : []);
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  const groups = mastery.subjects || [];
  const totalTopics = groups.flatMap((g) => g.topics || []);
  const strong = totalTopics.filter((t) => t.status === 'strong').length;
  const weak = totalTopics.filter((t) => t.status === 'weak').length;
  const developing = totalTopics.filter((t) => t.status === 'developing').length;
  const avg = averageScore(history);

  if (loading) return <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}><ActivityIndicator color={colors.brand} size="large" /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>YOUR PROGRESS</Text>
      <Text style={styles.title}>Progress</Text>
      <Text style={styles.subtext}>See how your learning is improving over time.</Text>

      <View style={styles.stats}>
        <Card icon="time-outline" label="Sessions" value={history.length} colors={colors} styles={styles} />
        <Card icon="trending-up-outline" label="Avg score" value={avg == null ? '—' : `${avg}%`} colors={colors} styles={styles} />
      </View>
      <View style={styles.stats}>
        <Card icon="checkmark-circle-outline" label="Strong" value={strong} colors={colors} styles={styles} color={colors.successDeep} bg={colors.successSoft} />
        <Card icon="alert-circle-outline" label="Weak" value={weak} colors={colors} styles={styles} color={colors.danger} bg={colors.dangerSoft} />
      </View>

      <Text style={styles.section}>Subject mastery</Text>
      {groups.length === 0 ? (
        <View style={styles.empty}><Text style={styles.emptyText}>No mastery data yet. Complete practice sessions to see progress.</Text></View>
      ) : groups.map((group) => {
        const topics = group.topics || [];
        const s = topics.filter((t) => t.status === 'strong').length;
        const pct = topics.length ? Math.round((s / topics.length) * 100) : 0;
        return (
          <View key={group.subject?._id || nameOf(group.subject)} style={styles.subjectCard}>
            <View style={styles.subjectRow}>
              <Text style={styles.subjectName}>{nameOf(group.subject)}</Text>
              <Text style={styles.subjectPct}>{pct}%</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
            <Text style={styles.subjectMeta}>{s} strong · {topics.filter((t)=>t.status==='developing').length} developing · {topics.filter((t)=>t.status==='weak').length} weak</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

function Card({ icon, label, value, colors, styles, color, bg }) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: bg || colors.primarySoft }]}><Ionicons name={icon} size={18} color={color || colors.brand} /></View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 },
  statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  statValue: { fontSize: 24, fontWeight: '700', color: colors.primaryDark },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  section: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginTop: 14, marginBottom: 12 },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.line },
  emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
  subjectCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, marginBottom: 10 },
  subjectRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  subjectName: { color: colors.primaryDark, fontSize: 15, fontWeight: '700' },
  subjectPct: { color: colors.brand, fontSize: 14, fontWeight: '700' },
  track: { height: 8, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999, backgroundColor: colors.brand },
  subjectMeta: { color: colors.muted, fontSize: 12, marginTop: 8 },
});
