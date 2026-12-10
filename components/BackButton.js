import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useScreenTheme } from '../theme';

// A small back arrow for pages opened on top of a tab, like Progress or Bookmarks.
// It hides itself on the tab pages, where there is nothing to go back to.
export default function BackButton({ style }) {
  const navigation = useNavigation();
  const { colors, styles } = useScreenTheme(makeStyles);

  // tab pages belong to the tab navigator, pages opened on top belong to the stack
  if (navigation.getState()?.type !== 'stack') return null;

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Main');
  };

  return (
    <TouchableOpacity
      style={[styles.btn, style]}
      onPress={goBack}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      testID="back-button"
    >
      <Ionicons name="arrow-back" size={20} color={colors.text} />
      <Text style={styles.text}>Back</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingRight: 10, marginBottom: 8 },
  text: { color: colors.text, fontSize: 15, fontWeight: '600' },
});
