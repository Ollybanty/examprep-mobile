import React, { useContext } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import BrandMark from '../components/BrandMark';
import FigmaButton from '../components/FigmaButton';
import { AuthContext } from '../App';

export default function VerifiedScreen({ route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { login, showFlash } = useContext(AuthContext);
  const { token, user, notice } = route?.params || {};

  const onContinue = async () => {
    if (notice) showFlash(notice);
    if (token && user) {
      await login(token, user);
      return;
    }
  };

  return (
    <View style={styles.container}>
      <BrandMark width={180} height={45} style={{ marginBottom: 40 }} />
      <View style={styles.iconWrap}>
        <Ionicons name="checkmark" size={52} color={colors.white} />
      </View>
      <Text style={styles.title}>Verified!</Text>
      <Text style={styles.subtitle}>Your email has been successfully                          verified.</Text>
      <FigmaButton title="Continue" onPress={onContinue} style={{ width: '100%', marginTop: 28 }} />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 24, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 110, height: 110, borderRadius: 55, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  title: { fontSize: 48, lineHeight: 56, fontWeight: '700', color: colors.primaryDark, marginBottom: 12, textAlign: 'center' },
  subtitle: { fontSize: 16, lineHeight: 26, color: colors.primaryDark, textAlign: 'center', paddingHorizontal: 16, fontWeight: '500' },
});
