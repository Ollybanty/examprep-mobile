import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useScreenTheme } from '../theme';

// Previous and Next under a list, driven by the backend's pagination fields
export default function AdminPager({ page, pages, onChange, disabled }) {
  const { styles } = useScreenTheme(makeStyles);
  if (!pages || pages <= 1) return null;
  const canPrev = page > 1 && !disabled;
  const canNext = page < pages && !disabled;
  return (
    <View style={styles.row}>
      <TouchableOpacity testID="admin-page-prev" disabled={!canPrev} onPress={() => onChange(page - 1)} style={[styles.btn, !canPrev && styles.off]}>
        <Text style={styles.btnText}>Previous</Text>
      </TouchableOpacity>
      <Text style={styles.label}>Page {page} of {pages}</Text>
      <TouchableOpacity testID="admin-page-next" disabled={!canNext} onPress={() => onChange(page + 1)} style={[styles.btn, !canNext && styles.off]}>
        <Text style={styles.btnText}>Next</Text>
      </TouchableOpacity>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 10 },
  btn: { borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  off: { opacity: 0.4 },
  btnText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
});
