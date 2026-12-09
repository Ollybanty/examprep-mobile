import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';

export default function FigmaButton({
  title,
  onPress,
  variant = 'primary', // primary | secondary | ghost
  loading = false,
  disabled = false,
  icon,
  style,
  textStyle,
  testID,
}) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.85}
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.base,
        isPrimary && styles.primary,
        isSecondary && styles.secondary,
        variant === 'ghost' && styles.ghost,
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.white : colors.primary} />
      ) : (
        <View style={styles.row}>
          <Text
            style={[
              styles.text,
              isPrimary && styles.textPrimary,
              isSecondary && styles.textSecondary,
              variant === 'ghost' && styles.textGhost,
              textStyle,
            ]}
          >
            {title}
          </Text>
          {icon ? <Ionicons name={icon} size={18} color={isPrimary ? colors.white : colors.primary} style={{ marginLeft: 8 }} /> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    base: {
      minHeight: 52,
      borderRadius: 12,
      paddingHorizontal: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    primary: {
      backgroundColor: colors.primaryDark, // Figma dark navy button fill seen on mobile screens
      borderColor: colors.primaryDark,
    },
    secondary: {
      backgroundColor: colors.white,
      borderColor: colors.primary,
    },
    ghost: {
      backgroundColor: 'transparent',
      borderColor: 'transparent',
      minHeight: 44,
    },
    disabled: { opacity: 0.6 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    text: { fontSize: 16, fontWeight: '600' },
    textPrimary: { color: colors.white },
    textSecondary: { color: colors.primary },
    textGhost: { color: colors.primary },
  });
