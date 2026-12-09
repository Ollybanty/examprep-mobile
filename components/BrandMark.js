import React from 'react';
import { Image, StyleSheet } from 'react-native';

// Figma logo asset (exact logo used in Hi-Fi screens).
export default function BrandMark({ width = 220, height = 54, size, style }) {
  const w = size ? size * 4 : width;
  const h = size ? size : height;
  // If size was passed (old API), treat as height-ish square mark; but our logo is wide.
  if (size) {
    return (
      <Image
        source={require('../assets/figma-logo.png')}
        style={[styles.mark, { width: Math.round(size * 3.2), height: size }, style]}
        resizeMode="contain"
        accessible
        accessibilityLabel="ExamPrep NG logo"
      />
    );
  }
  return (
    <Image
      source={require('../assets/figma-logo.png')}
      style={[styles.mark, { width: w, height: h }, style]}
      resizeMode="contain"
      accessible
      accessibilityLabel="ExamPrep NG logo"
    />
  );
}

const styles = StyleSheet.create({
  mark: { alignSelf: 'center' },
});
