import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { bookmarksAPI, errorText, reportsAPI, unwrap } from '../services/api';

const REASON_MAX = 1000;

// Bookmark and "Report a problem" for one question, used in the practice runner and the review.
// testPrefix keeps the testIDs readable, e.g. practice-bookmark or review-3-report.
export default function SessionQuestionActions({ questionId, bookmarked, onBookmarkChange, testPrefix = 'question' }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [saving, setSaving] = useState(false);
  const [bookmarkError, setBookmarkError] = useState('');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reported, setReported] = useState(false);

  // A new question starts with a closed, empty report box
  useEffect(() => {
    setOpen(false);
    setReason('');
    setReportError('');
    setReported(false);
    setBookmarkError('');
  }, [questionId]);

  const toggleBookmark = async () => {
    if (saving || !questionId) return;
    setSaving(true);
    setBookmarkError('');
    try {
      const payload = unwrap(await bookmarksAPI.toggle(questionId));
      onBookmarkChange?.(String(questionId), Boolean(payload.bookmarked));
    } catch (err) {
      setBookmarkError(errorText(err, 'Could not save the bookmark. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const sendReport = async () => {
    const text = reason.trim();
    if (!text) { setReportError('Tell us what is wrong with this question.'); return; }
    if (text.length > REASON_MAX) { setReportError(`Keep it under ${REASON_MAX} characters.`); return; }
    setSending(true);
    setReportError('');
    try {
      await reportsAPI.reportQuestion(questionId, text);
      setReported(true);
      setOpen(false);
    } catch (err) {
      setReportError(errorText(err, 'Could not send the report. Try again.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TouchableOpacity onPress={toggleBookmark} disabled={saving} activeOpacity={0.8} style={styles.action} testID={`${testPrefix}-bookmark`} accessibilityLabel={bookmarked ? 'Remove bookmark' : 'Bookmark this question'}>
          {saving ? <ActivityIndicator size="small" color={colors.brand} /> : <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={16} color={colors.brand} />}
          <Text style={styles.actionText}>{bookmarked ? 'Bookmarked' : 'Bookmark'}</Text>
        </TouchableOpacity>
        {reported ? (
          <View style={styles.action} testID={`${testPrefix}-reported`}>
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={[styles.actionText, { color: colors.success }]}>Reported</Text>
          </View>
        ) : (
          <TouchableOpacity onPress={() => { setOpen(!open); setReportError(''); }} activeOpacity={0.8} style={styles.action} testID={`${testPrefix}-report`}>
            <Ionicons name="flag-outline" size={16} color={colors.brand} />
            <Text style={styles.actionText}>Report a problem</Text>
          </TouchableOpacity>
        )}
      </View>
      {bookmarkError ? <Text style={styles.error}>{bookmarkError}</Text> : null}

      {open && !reported ? (
        <View style={styles.box}>
          <Text style={styles.boxLabel}>What is wrong with this question?</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="For example, the marked answer is wrong"
            placeholderTextColor={colors.faint}
            multiline
            maxLength={REASON_MAX}
            style={styles.input}
            testID={`${testPrefix}-report-reason`}
          />
          <Text style={styles.counter}>{reason.length}/{REASON_MAX}</Text>
          {reportError ? <Text style={styles.error}>{reportError}</Text> : null}
          <View style={styles.boxButtons}>
            <TouchableOpacity onPress={() => { setOpen(false); setReportError(''); }} style={[styles.boxBtn, styles.boxBtnGhost]} testID={`${testPrefix}-report-cancel`}>
              <Text style={[styles.boxBtnText, styles.boxBtnTextGhost]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={sendReport} disabled={sending} style={[styles.boxBtn, sending && { opacity: 0.6 }]} testID={`${testPrefix}-report-send`}>
              {sending ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.boxBtnText}>Send report</Text>}
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  wrap: { marginTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  actionText: { color: colors.brand, fontSize: 13, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 12, marginTop: 6 },
  box: { marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceAlt },
  boxLabel: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10, color: colors.textBody, backgroundColor: colors.white, fontSize: 14, textAlignVertical: 'top' },
  counter: { color: colors.faint, fontSize: 11, textAlign: 'right', marginTop: 4 },
  boxButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  boxBtn: { minHeight: 38, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryDark },
  boxBtnGhost: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  boxBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  boxBtnTextGhost: { color: colors.primaryDark },
});
