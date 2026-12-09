import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { needsAttention } from '../services/analytics';

const ICONS = { teachers: 'hourglass-outline', reports: 'flag-outline', flagged: 'alert-circle-outline' };

// Links to the admin queues that have work waiting
export default function AdminAttention({ data, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  if (!data) return null;
  const items = needsAttention(data);
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Needs attention</Text>
      {items.length === 0 ? <Text style={styles.quiet}>Nothing needs your attention right now.</Text> : items.map((item) => (
        <TouchableOpacity key={item.key} testID={`attention-${item.key}`} style={styles.row} activeOpacity={0.85} onPress={() => navigation.navigate(item.route, item.params)}>
          <Ionicons name={ICONS[item.key]} size={18} color={colors.amberStrong} />
          <Text style={styles.text}>{item.text}</Text>
          <Text style={styles.link}>{item.key === 'flagged' ? 'View' : 'Review'}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap: { marginBottom: 16 },
  title: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  quiet: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.amberSoft, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.line },
  text: { flex: 1, color: colors.textBody, fontSize: 13, fontWeight: '600' },
  link: { color: colors.brand, fontSize: 13, fontWeight: '700' },
});
