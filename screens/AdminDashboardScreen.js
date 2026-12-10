import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { adminAPI, unwrap } from '../services/api';
import { headlineStats } from '../services/analytics';
import { useFocusEffect } from '@react-navigation/native';
import AdminAttention from '../components/AdminAttention';
import BackButton from '../components/BackButton';
import { Skeleton, StatBones } from '../components/Skeleton';

const ITEMS = [
  { title: 'Manage Students', icon: 'people-outline', route: 'ManageStudents', detail: 'View and manage students' },
  { title: 'Teachers', icon: 'school-outline', route: 'TeachersAdmin', detail: 'Review teacher accounts' },
  { title: 'Analytics', icon: 'stats-chart-outline', route: 'AdminAnalytics', detail: 'Platform performance' },
  { title: 'Reports', icon: 'flag-outline', route: 'ReportsAdmin', detail: 'Review student error reports' },
  { title: 'Exam Management', icon: 'library-outline', route: 'ExamManagement', detail: 'Exams and questions' },
  { title: 'Payment Management', icon: 'card-outline', route: 'PaymentManagement', detail: 'Plans and payments' },
  { title: 'Activity Log', icon: 'time-outline', route: 'ActivityLog', detail: 'Recently closed reports' },
  { title: 'Settings', icon: 'settings-outline', route: 'AdminSettings', detail: 'App configuration' },
  { title: 'Admin Profile', icon: 'person-circle-outline', route: 'AdminProfile', detail: 'Your admin account' },
];

export default function AdminDashboardScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [data, setData] = useState(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    adminAPI.analytics().then((res) => { if (active) setData(unwrap(res) || {}); }).catch(() => { if (active) setData((d) => d || {}); });
    return () => { active = false; };
  }, []));
  const h = headlineStats(data);
  const stats = [
    { label: 'Students', value: h.students },
    { label: 'Teachers', value: h.teachers },
    { label: 'Questions', value: h.questions },
    { label: 'Open reports', value: h.openReports },
  ].filter((s) => s.value != null);
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>Admin Dashboard</Text>
      <Text style={styles.subtext}>Manage users, content, and platform activity.</Text>
      {!data ? <Skeleton testID="admin-home-skeleton"><StatBones count={4} /></Skeleton> : stats.length ? (
        <View style={styles.statsRow}>
          {stats.map((s) => (
            <View key={s.label} style={styles.statCard}><Text style={styles.statValue}>{s.value}</Text><Text style={styles.statLabel}>{s.label}</Text></View>
          ))}
        </View>
      ) : null}
      <AdminAttention data={data} navigation={navigation} />
      <View style={styles.grid}>
        {ITEMS.map((item) => (
          <TouchableOpacity key={item.title} style={styles.card} activeOpacity={0.85} onPress={() => navigation.navigate(item.route)}>
            <View style={styles.iconWrap}><Ionicons name={item.icon} size={22} color={colors.brand} /></View>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardDetail}>{item.detail}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statCard: { width: '48%', backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.lineSoft },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.primaryDark },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 3 },
  card: { width: '48%', backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, minHeight: 130 },
  iconWrap: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardDetail: { color: colors.muted, fontSize: 12, lineHeight: 17 },
});
