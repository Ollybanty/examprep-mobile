import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';

// The bottom menu. It sits under every page (not inside the tab screens), so pages that open
// on top of a tab, like Progress or Bookmarks, still have it.
export default function SharedTabBar({ tabs, activeTab, onSelect, onLayout }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  return (
    <View style={styles.bar} onLayout={onLayout} testID="tab-bar">
      {tabs.map((tab) => {
        const active = tab.name === activeTab;
        const color = active ? colors.brand : colors.muted;
        return (
          <TouchableOpacity
            key={tab.name}
            style={styles.item}
            onPress={() => onSelect(tab.name)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={tab.label}
            testID={`tab-${tab.name}`}
          >
            <Ionicons name={active ? tab.iconActive : tab.icon} size={21} color={color} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    height: 68,
    paddingBottom: 8,
    paddingTop: 8,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10, fontWeight: '600', letterSpacing: 0.2, marginTop: 2 },
});
