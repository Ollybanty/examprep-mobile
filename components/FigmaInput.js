import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';

export default function FigmaInput({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = 'none',
  error,
  rightIcon,
  onRightPress,
  style,
  inputStyle,
  multiline,
  maxLength,
  testID,
}) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const isPassword = !!secureTextEntry;
  return (
    <View style={[styles.wrap, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.field, focused && styles.fieldFocused, !!error && styles.fieldError]}>
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          secureTextEntry={isPassword ? hidden : false}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, multiline && styles.multiline, inputStyle]}
          multiline={multiline}
          maxLength={maxLength}
        />
        {isPassword ? (
          <TouchableOpacity onPress={() => setHidden((v) => !v)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
          </TouchableOpacity>
        ) : rightIcon ? (
          <TouchableOpacity onPress={onRightPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name={rightIcon} size={20} color={colors.muted} />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    wrap: { marginBottom: 14 },
    label: { color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 8 },
    field: {
      minHeight: 52,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
    },
    fieldFocused: { borderColor: colors.brand },
    fieldError: { borderColor: colors.danger },
    input: {
      flex: 1,
      color: colors.textBody,
      fontSize: 14,
      paddingVertical: 12,
    },
    multiline: { minHeight: 96, textAlignVertical: 'top' },
    error: { color: colors.danger, fontSize: 12, marginTop: 6 },
  });
