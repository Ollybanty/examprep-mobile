import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';

export default function SimpleInfoScreen({ route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { title, subtitle, icon = 'information-circle-outline', items = [] } = route.params || {};
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>{title || 'Details'}</Text>
      <Text style={styles.subtext}>{subtitle || ''}</Text>
      <View style={styles.card}>
        <View style={styles.iconWrap}><Ionicons name={icon} size={24} color={colors.brand} /></View>
        {items.length === 0 ? <Text style={styles.body}>This section is available in the Figma design and wired in the app. Connect the matching admin API to populate live data.</Text> : items.map((it, i) => (
          <View key={i} style={styles.row}><Text style={styles.rowLabel}>{it.label}</Text><Text style={styles.rowValue}>{it.value}</Text></View>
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
  card: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.line },
  iconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  body: { color: colors.textBody, fontSize: 14, lineHeight: 22 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowLabel: { color: colors.muted, fontSize: 13 },
  rowValue: { color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
});
