import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenTheme } from '../theme';
import { adminAPI, unwrap, errorText } from '../services/api';
import { PERIOD_CHOICES, questionBars, statGroups } from '../services/analytics';
import AdminPills from '../components/AdminPills';
import AdminAttention from '../components/AdminAttention';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function AdminAnalyticsScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError('');
    try {
      const res = await adminAPI.analytics({ days });
      if (id === requestId.current) setData(unwrap(res));
    } catch (e) {
      if (id === requestId.current) setError(errorText(e, 'Analytics could not load right now.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [days]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const barColours = { published: colors.success, reviewed: colors.brand, draft: colors.subtle, flagged: colors.danger };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>Analytics</Text>
      <Text style={styles.subtext}>How the platform is being used.</Text>

      <AdminPills
        testIDPrefix="analytics-days"
        options={PERIOD_CHOICES.map((d) => ({ value: String(d), label: `${d} days` }))}
        value={String(days)}
        onChange={(v) => setDays(Number(v))}
      />
      {data?.period ? <Text testID="analytics-period" style={styles.period}>From {formatDate(data.period.from)} to {formatDate(data.period.to)}</Text> : null}

      {loading && !data ? <PageSkeleton heading={false} stats={4} cards={2} style={{ marginTop: 12 }} /> : null}
      {error ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity testID="analytics-retry" onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : null}

      {data ? (
        <View style={loading ? styles.fading : null}>
          <AdminAttention data={data} navigation={navigation} />

          {statGroups(data).map((group) => (
            <View key={group.title} style={styles.group}>
              <Text style={styles.groupTitle}>{group.title}</Text>
              <View style={styles.grid}>
                {group.items.map((s) => (
                  <View key={s.label} style={styles.card}>
                    <Text style={styles.value}>{s.value}</Text>
                    <Text style={styles.label}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}

          <View style={styles.group}>
            <Text style={styles.groupTitle}>Question bank</Text>
            {questionBars(data).map((b) => (
              <View key={b.status} style={styles.barRow}>
                <View style={styles.barHead}>
                  <Text style={styles.barLabel}>{b.status.charAt(0).toUpperCase() + b.status.slice(1)}</Text>
                  <Text style={styles.barLabel}>{b.count}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${b.percent}%`, backgroundColor: barColours[b.status] }]} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  period: { color: colors.muted, fontSize: 12, marginBottom: 14 },
  fading: { opacity: 0.6 },
  group: { marginBottom: 18 },
  groupTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '48%', backgroundColor: colors.surfaceAlt, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.line },
  value: { fontSize: 22, fontWeight: '700', color: colors.primaryDark },
  label: { color: colors.muted, fontSize: 12, marginTop: 4 },
  barRow: { marginBottom: 12 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  barLabel: { color: colors.textBody, fontSize: 13, fontWeight: '600' },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceSoft, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5 },
  empty: { marginTop: 8, marginBottom: 16, backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line },
  emptyText: { color: colors.muted, lineHeight: 20 },
  link: { color: colors.brand, fontSize: 13, fontWeight: '700', marginTop: 8 },
});
