import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useScreenTheme } from '../theme';

// A row of filter pills. options: [{ value, label }]
export default function AdminPills({ options, value, onChange, testIDPrefix = 'admin-pill' }) {
  const { styles } = useScreenTheme(makeStyles);
  return (
    <View style={styles.row}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <TouchableOpacity
            key={o.value || 'all'}
            testID={`${testIDPrefix}-${o.value || 'all'}`}
            style={[styles.pill, active && styles.pillActive]}
            onPress={() => onChange(o.value)}
          >
            <Text style={[styles.text, active && styles.textActive]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  pillActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  text: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  textActive: { color: colors.primaryDark, fontWeight: '700' },
});
