import React, { useContext } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import AdminInviteCard from '../components/AdminInviteCard';
import BackButton from '../components/BackButton';

export default function AdminProfileScreen() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);

  const Row = ({ label, value }) => (
    <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={styles.rowValue}>{value || '—'}</Text></View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>Admin Profile</Text>
      <Text style={styles.subtext}>Your admin account details.</Text>

      <View style={styles.card}>
        <View style={styles.avatar}><Ionicons name="person" size={22} color={colors.brand} /></View>
        <Row label="Name" value={user?.full_name || user?.name} />
        <Row label="Email" value={user?.email} />
        <Row label="Role" value={user?.role} />
        <Row label="Plan" value={user?.plan_tier || 'free'} />
        <Row label="Status" value={user?.is_active === false ? 'Off' : 'Active'} />
      </View>

      <AdminInviteCard />

      <Text style={styles.hint}>Admins manage users, questions, reports and teacher approvals. Plan changes between Free and Pro are made for students from Manage Students.</Text>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  rowValue: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', flex: 1, textAlign: 'right' },
  cardTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: colors.primaryDark, fontSize: 14, marginVertical: 12 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
