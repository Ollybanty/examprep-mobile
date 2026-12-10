import React, { useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { analyticsAPI, unwrap } from '../services/api';
import { examIdOf, idOf, nameOf, statusColor, statusLabel } from '../services/ui';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

export default function WeakTopicsScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);
  const [data, setData] = useState({ subjects: [], recommended_topics: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const payload = unwrap(await analyticsAPI.mastery());
        if (active) setData(payload || {});
      } catch (_) {
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const recommended = data.recommended_topics || [];
  const groups = data.subjects || [];

  const studyTopic = (subject, topic) => {
    const subjectId = idOf(subject);
    const topicId = idOf(topic);
    if (!subjectId || !topicId) return;
    navigation.navigate('Practice', {
      examId: examIdOf(user),
      subjectId,
      topicId,
      subjectName: nameOf(subject),
      topicName: nameOf(topic),
      fromWeakTopics: true,
    });
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackButton />
        <PageSkeleton rows={5} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ANALYTICS</Text>
      <Text style={styles.title}>Weak Topics</Text>
      <Text style={styles.subtext}>
        Your weakest topics are ranked first. Practise them to improve your mastery.
      </Text>

      <View style={styles.legend}>
        {['weak', 'developing', 'strong', 'unrated'].map((status) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: statusColor(status, colors) }]} />
            <Text style={styles.legendText}>{statusLabel(status)}</Text>
          </View>
        ))}
      </View>

      {recommended.length > 0 && (
        <View style={styles.recommendCard}>
          <Text style={styles.sectionTitle}>Practise these next</Text>
          {recommended.map((item, i) => (
            <TouchableOpacity
              key={item.topic?._id || i}
              style={styles.recommendRow}
              activeOpacity={0.85}
              onPress={() => studyTopic(item.subject, item.topic)}
            >
              <View style={styles.rankBadge}><Text style={styles.rankText}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.recommendName}>{item.topic?.name || 'Topic'}</Text>
                <Text style={styles.recommendMeta}>
                  {item.subject?.name || 'Subject'} · {item.weighted_accuracy != null ? `${item.weighted_accuracy}% accuracy` : 'no attempts yet'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.brand} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {groups.length === 0 && (
        <View style={styles.emptyCard}>
          <Ionicons name="analytics-outline" size={34} color={colors.primaryMid} />
          <Text style={styles.emptyTitle}>No mastery data yet</Text>
          <Text style={styles.emptyText}>Finish a few practice questions and your topic breakdown will appear here.</Text>
        </View>
      )}

      {groups.map((group) => (
        <View key={group.subject?._id} style={styles.groupCard}>
          <Text style={styles.groupTitle}>{group.subject?.name || 'Subject'}</Text>
          {(group.topics || []).map((row) => (
            <TouchableOpacity key={row.topic?._id} activeOpacity={0.8} style={styles.topicRow} onPress={() => studyTopic(group.subject, row.topic)}>
              <View style={[styles.dot, { backgroundColor: statusColor(row.status, colors) }]} />
              <Text style={styles.topicName}>{row.topic?.name || 'Topic'}</Text>
              <Text style={styles.topicStatus}>{statusLabel(row.status)}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.faint} />
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  centred: { justifyContent: 'center', alignItems: 'center' },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { color: colors.muted, fontSize: 11 },
  recommendCard: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.lineSoft, borderRadius: 16, padding: 16, marginBottom: 16 },
  sectionTitle: { color: colors.primaryDark, fontWeight: '700', fontSize: 17, marginBottom: 10 },
  recommendRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  rankBadge: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginRight: 12, borderWidth: 1, borderColor: colors.line },
  rankText: { color: colors.brand, fontWeight: '700', fontSize: 12 },
  recommendName: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
  recommendMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
  groupCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  groupTitle: { color: colors.primaryDark, fontWeight: '700', fontSize: 16, marginBottom: 10 },
  topicRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#F0F3F8' },
  topicName: { color: colors.textBody, flex: 1, marginLeft: 10, fontSize: 13 },
  topicStatus: { color: colors.muted, fontSize: 11, marginRight: 8 },
});
