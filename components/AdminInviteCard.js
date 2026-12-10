import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, Alert } from 'react-native';
import { useScreenTheme } from '../theme';
import { adminAPI, unwrap, errorText } from '../services/api';
import { formatDateTime } from '../services/teacher';
import FigmaButton from './FigmaButton';

// Used on Teachers, Admin Settings and Admin Profile so the invite works the same everywhere
export default function AdminInviteCard({ style }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (value) => {
    setBusy(true);
    try {
      const data = unwrap(await adminAPI.inviteAdmin(value));
      const expires = data?.invite?.expires_at;
      Alert.alert('Invite sent', expires
        ? `We emailed a sign-up link to ${value}. It works until ${formatDateTime(expires)}.`
        : `We emailed a sign-up link to ${value}.`);
      setEmail('');
    } catch (e) {
      Alert.alert('Could not invite', errorText(e));
    } finally { setBusy(false); }
  };

  const invite = () => {
    const value = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return Alert.alert('Admin invite', 'Enter a valid email address.');
    Alert.alert('Send admin invite?', `${value} will get a link to create an admin account. Inviting the same email again replaces the old link.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send invite', onPress: () => send(value) },
    ]);
  };

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.cardTitle}>Invite an admin</Text>
      <Text style={styles.cardMeta}>Sends a sign-up link by email. The link expires after a short time.</Text>
      <TextInput testID="admin-invite-email" style={styles.input} value={email} onChangeText={setEmail} placeholder="Email address" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" />
      <FigmaButton testID="admin-invite-send" title="Send invite" onPress={invite} loading={busy} />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: colors.primaryDark, fontSize: 14, marginVertical: 12 },
});
