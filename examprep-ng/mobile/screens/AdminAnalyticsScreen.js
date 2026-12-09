import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { adminAPI, unwrap } from '../services/api';
import { allNumbers, headlineStats } from '../services/analytics';

export default function AdminAnalyticsScreen() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try { const res = await adminAPI.analytics(); if (active) setData(unwrap(res)); }
      catch (_) { if (active) setData(null); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  const h = headlineStats(data);
  const numbers = allNumbers(data);
  const stats = [
    { label: 'Students', value: h.students ?? '—', icon: 'people-outline' },
    { label: 'Teachers', value: h.teachers ?? '—', icon: 'school-outline' },
    { label: 'Questions', value: h.questions ?? '—', icon: 'help-circle-outline' },
    { label: h.days ? `Sessions (last ${h.days} days)` : 'Sessions', value: h.sessions ?? '—', icon: 'time-outline' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>Analytics</Text>
      <Text style={styles.subtext}>Platform overview and performance.</Text>
      {loading ? <ActivityIndicator color={colors.brand} style={{ marginTop: 30 }} /> : (
        <View style={styles.grid}>
          {stats.map((s) => (
            <View key={s.label} style={styles.card}>
              <View style={styles.iconWrap}><Ionicons name={s.icon} size={20} color={colors.brand} /></View>
              <Text style={styles.value}>{s.value}</Text>
              <Text style={styles.label}>{s.label}</Text>
            </View>
          ))}
        </View>
      )}
      {!loading && data ? (
        <View style={styles.allCard}>
          <Text style={styles.allTitle}>All numbers from the server</Text>
          {numbers.map(([k, v]) => (
            <View key={k} style={styles.allRow}>
              <Text style={styles.allLabel}>{k}</Text>
              <Text style={styles.allValue}>{v}</Text>
            </View>
          ))}
          {numbers.length === 0 ? (
            <Text style={styles.allMeta}>No numeric counters in this response yet.</Text>
          ) : null}
        </View>
      ) : null}
      {!loading && !data ? <View style={styles.empty}><Text style={styles.emptyText}>Analytics data is unavailable for this account/API right now.</Text></View> : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: '48%', backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line },
  iconWrap: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  value: { fontSize: 26, fontWeight: '700', color: colors.primaryDark },
  label: { color: colors.muted, fontSize: 12, marginTop: 4 },
  empty: { marginTop: 16, backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line },
  emptyText: { color: colors.muted, lineHeight: 20 },
  allCard: { backgroundColor: colors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, marginTop: 14 },
  allTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  allRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  allLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  allValue: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  allMeta: { color: colors.muted, fontSize: 12 },
});
