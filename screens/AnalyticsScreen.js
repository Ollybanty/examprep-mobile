import React, { useCallback, useContext, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { analyticsAPI, errorText, unwrap } from '../services/api';
import { fetchHistory } from '../services/history';
import { examIdOf, idOf, nameOf, statusColor } from '../services/ui';
import { masteryBadge, sessionSummary, trendOf } from '../services/studentStats';
import { Pills, ScoreChart } from '../components/studentUi';
import BackButton from '../components/BackButton';

const TREND_MODES = [
  { value: 'all', label: 'All' },
  { value: 'practice', label: 'Practice' },
  { value: 'cbt', label: 'Mocks' },
];

export default function AnalyticsScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mastery, setMastery] = useState({ subjects: [], recommended_topics: [] });
  const [sessions, setSessions] = useState([]);
  const [trendMode, setTrendMode] = useState('all');
  const [shownSubject, setShownSubject] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    (async () => {
      setError('');
      const [m, h] = await Promise.all([
        analyticsAPI.mastery().catch((err) => ({ failed: err })),
        fetchHistory().catch((err) => ({ failed: err })),
      ]);
      if (!active) return;
      if (m?.failed || h?.failed) setError(errorText(m?.failed || h?.failed, 'Some numbers could not load.'));
      const data = m?.failed ? null : unwrap(m);
      setMastery(data || { subjects: [], recommended_topics: [] });
      setSessions(h?.failed ? [] : h.sessions);
      const first = idOf((data?.subjects || [])[0]?.subject);
      setShownSubject((current) => ((data?.subjects || []).some((g) => String(idOf(g.subject)) === String(current)) ? current : String(first || '')));
      setLoading(false);
    })();
    return () => { active = false; };
  }, []));

  const summary = sessionSummary(sessions);
  const points = trendOf(sessions, trendMode, 15);
  const groups = mastery.subjects || [];
  const recommended = mastery.recommended_topics || [];
  const group = groups.find((g) => String(idOf(g.subject)) === String(shownSubject));
  const examId = examIdOf(user);

  const practiseTopic = (subject, topic) => navigation.navigate('Practice', {
    examId, subjectId: idOf(subject), topicId: idOf(topic), subjectName: nameOf(subject), topicName: nameOf(topic),
  });
  const practiseWeak = (subject) => navigation.navigate('Practice', {
    examId, subjectId: idOf(subject), subjectName: nameOf(subject), weakTopics: true,
  });

  if (loading) return <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}><ActivityIndicator color={colors.brand} size="large" /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ANALYTICS</Text>
      <Text style={styles.title}>Analytics</Text>
      <Text style={styles.subtext}>Track your performance and learning trends.</Text>

      {error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text></View> : null}

      <View style={styles.stats}>
        <Stat label="Average" value={summary.average == null ? '—' : `${summary.average}%`} styles={styles} testID="analytics-average" />
        <Stat label="Sessions finished" value={summary.finished} styles={styles} testID="analytics-finished" />
      </View>
      <View style={styles.stats}>
        <Stat label="Best score" value={summary.best == null ? '—' : `${summary.best}%`} styles={styles} testID="analytics-best" />
        <Stat label="Mock average" value={summary.mockAverage == null ? '—' : `${summary.mockAverage}%`} styles={styles} testID="analytics-mock-average" />
      </View>

      <Text style={styles.section}>Score trend</Text>
      <View style={styles.card}>
        <Pills options={TREND_MODES} value={trendMode} onChange={setTrendMode} testIDPrefix="analytics-trend" />
        <Text style={styles.cardHint}>Your last {points.length || 15} finished sessions, oldest on the left.</Text>
        <ScoreChart points={points} height={130} emptyText="Finish a session to see your trend here." />
      </View>

      <Text style={styles.section}>Topics to work on</Text>
      {recommended.length === 0 ? (
        <Text style={styles.muted}>No weak topics right now. Topics need a few answers before they get a rating.</Text>
      ) : recommended.map((r) => (
        <View key={`${idOf(r.subject)}-${idOf(r.topic)}`} style={styles.weakRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{nameOf(r.topic)}</Text>
            <Text style={styles.rowMeta}>{nameOf(r.subject)}{r.weighted_accuracy != null ? ` · ${Math.round(r.weighted_accuracy)}%` : ''}</Text>
          </View>
          <TouchableOpacity style={styles.smallBtn} onPress={() => practiseTopic(r.subject, r.topic)} testID={`analytics-practise-${idOf(r.topic)}`}>
            <Text style={styles.smallBtnText}>Practise</Text>
          </TouchableOpacity>
        </View>
      ))}

      <Text style={styles.section}>Topic mastery</Text>
      {groups.length === 0 ? <Text style={styles.muted}>No subjects yet.</Text> : (
        <>
          <Pills
            options={groups.map((g) => ({ value: String(idOf(g.subject)), label: nameOf(g.subject) }))}
            value={shownSubject}
            onChange={(v) => setShownSubject(String(v))}
            testIDPrefix="analytics-subject"
          />
          {group ? (
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.cardHint}>
                {group.summary?.strong ?? 0} strong, {group.summary?.developing ?? 0} developing, {group.summary?.weak ?? 0} weak, {group.summary?.unrated ?? 0} not rated yet
              </Text>
              {(group.summary?.weak ?? 0) > 0 ? (
                <TouchableOpacity style={styles.weakBtn} onPress={() => practiseWeak(group.subject)} testID="analytics-practise-weak">
                  <Ionicons name="flash-outline" size={16} color={colors.white} />
                  <Text style={styles.weakBtnText}>Practise weak topics</Text>
                </TouchableOpacity>
              ) : null}
              {(group.topics || []).length === 0 ? <Text style={styles.muted}>No topics in this subject yet.</Text> : null}
              {(group.topics || []).map((t) => {
                const pct = t.weighted_accuracy == null ? 0 : Math.round(t.weighted_accuracy);
                const tone = t.status === 'unrated' ? colors.brand : statusColor(t.status, colors);
                return (
                  <View key={idOf(t.topic)} style={styles.topic}>
                    <View style={styles.topicHead}>
                      <Text style={styles.topicName}>{nameOf(t.topic)}</Text>
                      <Text style={styles.rowMeta}>{t.attempts_count || 0} answered</Text>
                      <View style={[styles.badge, { backgroundColor: t.status === 'unrated' ? colors.surfaceSoft : `${statusColor(t.status, colors)}22` }]}>
                        <Text style={[styles.badgeText, { color: t.status === 'unrated' ? colors.muted : statusColor(t.status, colors) }]}>{masteryBadge(t.status)}</Text>
                      </View>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: `${pct}%`, backgroundColor: tone }]} /></View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value, styles, testID }) {
  return (
    <View style={styles.statCard} testID={testID}>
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
  notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 12 },
  noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 },
  statValue: { fontSize: 24, fontWeight: '700', color: colors.primaryDark },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  section: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginTop: 18, marginBottom: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line },
  cardHint: { color: colors.muted, fontSize: 12, marginTop: 8, marginBottom: 10, lineHeight: 18 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  weakRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 10 },
  rowTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '600' },
  rowMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  smallBtn: { backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  smallBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  weakBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9, marginBottom: 12 },
  weakBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  topic: { marginBottom: 14 },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  topicName: { color: colors.primaryDark, fontSize: 14, fontWeight: '600', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  track: { height: 8, borderRadius: 999, backgroundColor: colors.surfaceSoft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
});
