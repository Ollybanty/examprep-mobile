// Small pieces shared by the student screens: filter pills, paging, a score chart and a read only question card
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { optionRows } from '../services/ui';
import { shortDate } from '../services/studentStats';

export const scoreColor = (pct, colors) =>
  pct >= 70 ? colors.success : pct >= 50 ? colors.amber : colors.danger;

export function Pills({ options, value, onChange, testIDPrefix = 'pill' }) {
  const { styles } = useScreenTheme(makeStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
      {options.map((option) => {
        const active = String(option.value) === String(value);
        return (
          <TouchableOpacity
            key={String(option.value)}
            style={[styles.pill, active && styles.pillActive]}
            onPress={() => onChange(option.value)}
            activeOpacity={0.8}
            testID={`${testIDPrefix}-${String(option.value || 'all').toLowerCase()}`}
          >
            <Text style={[styles.pillText, active && styles.pillTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function Pager({ page, pages, onChange, testIDPrefix = 'page', disabled = false }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  if (pages <= 1) return null;
  const canPrev = page > 1 && !disabled;
  const canNext = page < pages && !disabled;
  return (
    <View style={styles.pager}>
      <TouchableOpacity style={[styles.pageBtn, !canPrev && styles.pageBtnOff]} disabled={!canPrev} onPress={() => onChange(page - 1)} testID={`${testIDPrefix}-prev`}>
        <Ionicons name="chevron-back" size={16} color={canPrev ? colors.brand : colors.faint} />
        <Text style={[styles.pageBtnText, !canPrev && styles.pageBtnTextOff]}>Previous</Text>
      </TouchableOpacity>
      <Text style={styles.pageText}>Page {page} of {pages}</Text>
      <TouchableOpacity style={[styles.pageBtn, !canNext && styles.pageBtnOff]} disabled={!canNext} onPress={() => onChange(page + 1)} testID={`${testIDPrefix}-next`}>
        <Text style={[styles.pageBtnText, !canNext && styles.pageBtnTextOff]}>Next</Text>
        <Ionicons name="chevron-forward" size={16} color={canNext ? colors.brand : colors.faint} />
      </TouchableOpacity>
    </View>
  );
}

// Bars for each score, oldest on the left, with a dashed line at 50%
export function ScoreChart({ points, height = 120, emptyText, showLine = true }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  if (!points.length) return <Text style={styles.chartEmpty}>{emptyText}</Text>;
  return (
    <View>
      <View style={[styles.chart, { height }]}>
        {showLine ? <View style={[styles.halfLine, { bottom: height / 2 }]} /> : null}
        {points.map((p) => (
          <View key={p.id} style={styles.barSlot}>
            <Text style={styles.barValue}>{p.pct}</Text>
            <View style={[styles.bar, { height: Math.max(3, (p.pct / 100) * (height - 18)), backgroundColor: scoreColor(p.pct, colors) }]} />
          </View>
        ))}
      </View>
      <View style={styles.chartFoot}>
        <Text style={styles.chartFootText}>{shortDate(points[0].date)}</Text>
        {showLine ? <Text style={styles.chartFootText}>The dashed line is 50%</Text> : null}
        <Text style={styles.chartFootText}>{points.length > 1 ? shortDate(points[points.length - 1].date) : ''}</Text>
      </View>
    </View>
  );
}

// No answers here. Answers only show inside a practice.
export function QuestionCard({ question, heading, note, bookmarked, onBookmark, bookmarkLabel, onReport, onPractise, busy }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const id = question?._id;
  return (
    <View style={styles.qCard}>
      <Text style={styles.qHeading}>{heading}</Text>
      <Text style={styles.qStem}>{question?.stem_text || 'Question'}</Text>
      {optionRows(question?.options).map((o) => (
        <View key={`${id}-${o.label}`} style={styles.qOption}>
          <Text style={styles.qOptionLabel}>{o.label}</Text>
          <Text style={styles.qOptionText}>{o.text}</Text>
        </View>
      ))}
      {note ? <Text style={styles.qNote}>{note}</Text> : null}
      <View style={styles.qActions}>
        <TouchableOpacity style={styles.qAction} onPress={onBookmark} disabled={busy} testID={`bookmark-${id}`}>
          <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={16} color={colors.brand} />
          <Text style={styles.qActionText}>{bookmarkLabel || (bookmarked ? 'Bookmarked' : 'Bookmark')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.qAction} onPress={onReport} testID={`report-${id}`}>
          <Ionicons name="flag-outline" size={16} color={colors.brand} />
          <Text style={styles.qActionText}>Report</Text>
        </TouchableOpacity>
        {onPractise ? (
          <TouchableOpacity style={styles.qAction} onPress={onPractise} testID={`practise-${id}`}>
            <Ionicons name="bulb-outline" size={16} color={colors.brand} />
            <Text style={styles.qActionText}>Practise this topic</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  pills: { gap: 8, paddingBottom: 4, paddingRight: 8 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  pillActive: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  pillText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  pillTextActive: { color: colors.white },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 8 },
  pageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  pageBtnOff: { opacity: 0.5 },
  pageBtnText: { color: colors.brand, fontWeight: '700', fontSize: 13 },
  pageBtnTextOff: { color: colors.faint },
  pageText: { color: colors.muted, fontSize: 12 },
  chartEmpty: { color: colors.muted, fontSize: 13, paddingVertical: 12 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, borderBottomWidth: 1, borderBottomColor: colors.line, position: 'relative' },
  halfLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: colors.faint },
  barSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barValue: { color: colors.muted, fontSize: 9, marginBottom: 2 },
  bar: { width: '70%', maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  chartFootText: { color: colors.muted, fontSize: 11 },
  qCard: { backgroundColor: colors.white, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  qHeading: { color: colors.brand, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  qStem: { color: colors.primaryDark, fontSize: 14, lineHeight: 21, marginBottom: 10 },
  qOption: { flexDirection: 'row', gap: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.surfaceAlt, marginBottom: 6 },
  qOptionLabel: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
  qOptionText: { color: colors.textBody, fontSize: 13, flex: 1, lineHeight: 19 },
  qNote: { color: colors.muted, fontSize: 12, marginTop: 4 },
  qActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  qAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  qActionText: { color: colors.brand, fontSize: 12, fontWeight: '700' },
});
