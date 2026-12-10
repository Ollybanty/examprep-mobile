import React, { useContext } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { API_URL } from '../services/api';
import AdminInviteCard from '../components/AdminInviteCard';
import BackButton from '../components/BackButton';

const LINKS = [
  { title: 'Manage Students', detail: 'Plans (Free/Pro) and account activation', route: 'ManageStudents', icon: 'people-outline' },
  { title: 'Teachers', detail: 'Approvals and admin invites', route: 'TeachersAdmin', icon: 'school-outline' },
  { title: 'Reports', detail: 'Close student error reports', route: 'ReportsAdmin', icon: 'flag-outline' },
  { title: 'Exam Management', detail: 'Questions: draft, review, publish', route: 'ExamManagement', icon: 'library-outline' },
  { title: 'Payment Management', detail: 'Free vs Pro accounts (admin-managed)', route: 'PaymentManagement', icon: 'card-outline' },
  { title: 'Activity Log', detail: 'Recently closed reports', route: 'ActivityLog', icon: 'time-outline' },
];

export default function AdminSettingsScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>Admin Settings</Text>
      <Text style={styles.subtext}>Platform controls for this admin account.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Service</Text>
        <Text style={styles.row}><Text style={styles.rowLabel}>API</Text><Text style={styles.rowValue}>{API_URL}</Text></Text>
        <Text style={styles.row}><Text style={styles.rowLabel}>Signed in as</Text><Text style={styles.rowValue}>{user?.email || '—'}</Text></Text>
        <Text style={styles.row}><Text style={styles.rowLabel}>Your plan</Text><Text style={styles.rowValue}>{user?.plan_tier || 'free'}</Text></Text>
        <Text style={styles.hint}>There is no server-wide settings endpoint yet, so platform settings live in the sections below. Payments are admin-managed (Free/Pro) until real payments are connected.</Text>
      </View>

      <AdminInviteCard />

      <Text style={styles.section}>Sections</Text>
      {LINKS.map((item) => (
        <TouchableOpacity key={item.route} style={styles.linkCard} onPress={() => navigation.navigate(item.route)} activeOpacity={0.85}>
          <View style={styles.iconWrap}><Ionicons name={item.icon} size={20} color={colors.brand} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>{item.title}</Text>
            <Text style={styles.linkDetail}>{item.detail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  rowValue: { color: colors.primaryDark, fontSize: 12, fontWeight: '700', flex: 1, textAlign: 'right' },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: colors.primaryDark, fontSize: 14, marginVertical: 12 },
  section: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginTop: 6, marginBottom: 10 },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  iconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  linkDetail: { color: colors.muted, fontSize: 12, marginTop: 2 },
});
