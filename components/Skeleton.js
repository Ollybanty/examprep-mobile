import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';

// Grey placeholder shapes shown while a page waits for its data.
// One Skeleton wraps a group of shapes and gives them a single soft pulse,
// which stays still when the phone asks for reduced motion.

export function Skeleton({ children, style, testID = 'skeleton' }) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let loop = null;
    let cancelled = false;
    const start = (reduce) => {
      if (cancelled || reduce) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: Platform.OS !== 'web' }),
      ]));
      loop.start();
    };
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.()).then((reduce) => start(!!reduce)).catch(() => start(false));
    return () => { cancelled = true; loop?.stop(); };
  }, [pulse]);

  return (
    <Animated.View
      style={[{ opacity: pulse }, style]}
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      {children}
    </Animated.View>
  );
}

export function Bone({ width = '100%', height = 12, radius = 8, style }) {
  const { colors } = useTheme();
  return <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.track }, style]} />;
}

function Card({ children, style }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }, style]}>
      {children}
    </View>
  );
}

// A card with a title line and a few text lines
export function CardBones({ lines = 2, style }) {
  return (
    <Card style={style}>
      <Bone width="55%" height={16} />
      {Array.from({ length: lines }).map((_, i) => (
        <Bone key={i} width={i === lines - 1 ? '70%' : '92%'} height={11} style={{ marginTop: 10 }} />
      ))}
    </Card>
  );
}

// Rows like a list of sessions, classes or users
export function ListBones({ rows = 4, style }) {
  return (
    <View style={style}>
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i} style={styles.row}>
          <Bone width={40} height={40} radius={12} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Bone width={i % 2 ? '60%' : '75%'} height={14} />
            <Bone width="45%" height={10} style={{ marginTop: 8 }} />
          </View>
        </Card>
      ))}
    </View>
  );
}

// Number tiles, two to a row
export function StatBones({ count = 4, style }) {
  return (
    <View style={[styles.statGrid, style]}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} style={styles.stat}>
          <Bone width={34} height={34} radius={10} />
          <Bone width="50%" height={20} style={{ marginTop: 12 }} />
          <Bone width="70%" height={10} style={{ marginTop: 8 }} />
        </Card>
      ))}
    </View>
  );
}

// Page heading: small label, big title, one line of text
export function HeadingBones({ style }) {
  return (
    <View style={[{ marginTop: 8, marginBottom: 18 }, style]}>
      <Bone width={70} height={10} />
      <Bone width="62%" height={28} style={{ marginTop: 10 }} />
      <Bone width="85%" height={12} style={{ marginTop: 10 }} />
    </View>
  );
}

// A whole page: heading, optional tiles, then cards or rows
export function PageSkeleton({ heading = true, stats = 0, cards = 0, rows = 0, style }) {
  return (
    <Skeleton style={style}>
      {heading ? <HeadingBones /> : null}
      {stats ? <StatBones count={stats} /> : null}
      {Array.from({ length: cards }).map((_, i) => <CardBones key={i} lines={i % 2 ? 2 : 3} />)}
      {rows ? <ListBones rows={rows} /> : null}
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  stat: { width: '48.5%', padding: 14 },
});
