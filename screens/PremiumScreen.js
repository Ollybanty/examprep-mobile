import React from 'react';
import { View, Text, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import FigmaButton from '../components/FigmaButton';
import BackButton from '../components/BackButton';

const FEATURES = ['Unlimited practice questions', 'Full CBT mock exams', 'Detailed analytics & progress', 'Weak topic recommendations', 'Bookmark & review answers'];

export default function PremiumScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>GO PREMIUM</Text>
      <Text style={styles.title}>Unlock your best prep</Text>
      <Text style={styles.subtext}>Get full access to all ExamPrep NG features. Payment submission is not connected in this build yet; an admin can upgrade your account to Pro.</Text>

      <View style={styles.planCard}>
        <View style={styles.planBadge}><Text style={styles.planBadgeText}>RECOMMENDED</Text></View>
        <Text style={styles.planName}>Premium Plan</Text>
        <Text style={styles.price}>₦2,500 <Text style={styles.priceSub}>/ month</Text></Text>
        <View style={{ marginTop: 18 }}>
          {FEATURES.map((f) => (
            <View key={f} style={styles.featureRow}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={styles.featureText}>{f}</Text>
            </View>
          ))}
        </View>
        <FigmaButton title="Ask an admin to upgrade" onPress={() => Alert.alert('Admin-managed upgrades', 'Payments are not connected yet. An admin can upgrade your account to Pro. Contact support with your account email.')} style={{ marginTop: 22 }} />
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  planCard: { backgroundColor: colors.surfaceAlt, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.lineSoft },
  planBadge: { alignSelf: 'flex-start', backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginBottom: 14 },
  planBadgeText: { color: colors.brand, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  planName: { color: colors.primaryDark, fontSize: 22, fontWeight: '700', marginBottom: 8 },
  price: { color: colors.primaryDark, fontSize: 34, fontWeight: '700' },
  priceSub: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  featureText: { color: colors.textBody, fontSize: 14, flex: 1 },
});
