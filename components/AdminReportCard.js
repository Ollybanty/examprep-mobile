import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useScreenTheme } from '../theme';
import { formatDateTime } from '../services/teacher';

export const NOTE_MAX = 1000;

const STATUS_LABEL = { open: 'Open', resolved: 'Resolved', rejected: 'Rejected' };

// One student error report. Each open card keeps its own note, so typing on one card never fills another.
export default function AdminReportCard({ report, busy, onClose, onEditQuestion }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const q = report.question;
  const reporter = report.reporter
    ? `${report.reporter.full_name || 'A student'}${report.reporter.email ? ` (${report.reporter.email})` : ''}`
    : 'A student';
  const isOpen = report.status === 'open';
  const statusStyle = report.status === 'resolved' ? styles.badgeGreen : report.status === 'rejected' ? styles.badgeGrey : styles.badgeAmber;

  const close = (action) => {
    const text = note.trim();
    if (!text) return setNoteError('Add a short note on what was done. The student gets it in an email.');
    if (text.length > NOTE_MAX) return setNoteError(`Keep the note under ${NOTE_MAX} characters.`);
    setNoteError('');
    onClose(report, action, text);
  };

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.reporter}>{reporter}</Text>
        <Text style={[styles.badge, statusStyle]}>{STATUS_LABEL[report.status] || report.status}</Text>
      </View>
      <Text style={styles.meta}>Reported on {formatDateTime(report.created_at)}</Text>
      <Text style={styles.reason}>"{report.reason}"</Text>

      {q ? (
        <View style={styles.preview}>
          <Text style={styles.meta}>{[q.subject?.name, q.exam?.code || q.exam?.name, q.topic?.name, q.year, q.status].filter(Boolean).join('  ·  ')}</Text>
          <Text style={styles.stem}>{q.stem_text}</Text>
          {(q.options || []).map((o) => {
            const right = o.label === q.correct_option;
            return (
              <Text key={o.label} style={[styles.option, right && styles.optionRight]}>
                {o.label}. {o.text}{right ? '  (marked correct)' : ''}
              </Text>
            );
          })}
          <Text style={styles.meta}>{q.explanation_text ? q.explanation_text : 'No explanation yet.'}</Text>
          <TouchableOpacity testID={`report-edit-question-${report._id}`} onPress={() => onEditQuestion(q)}>
            <Text style={styles.link}>Edit this question</Text>
          </TouchableOpacity>
        </View>
      ) : <Text style={styles.meta}>This question has been removed.</Text>}

      {isOpen ? (
        <>
          <Text style={styles.label}>What did you do?</Text>
          <TextInput
            testID={`report-note-${report._id}`}
            style={[styles.input, noteError && styles.inputError]}
            value={note}
            onChangeText={(v) => { setNote(v); if (noteError) setNoteError(''); }}
            placeholder="For example: fixed option C, thanks for spotting it"
            placeholderTextColor={colors.muted}
            maxLength={NOTE_MAX}
            multiline
          />
          <Text style={styles.counter}>{note.length}/{NOTE_MAX}. Emailed to the student.</Text>
          {noteError ? <Text style={styles.error}>{noteError}</Text> : null}
          <View style={styles.btnRow}>
            <TouchableOpacity testID={`report-resolve-${report._id}`} disabled={busy} onPress={() => close('resolve')} style={styles.btn}>
              <Text style={styles.btnText}>{busy ? 'Saving…' : 'Resolve'}</Text>
            </TouchableOpacity>
            <TouchableOpacity testID={`report-reject-${report._id}`} disabled={busy} onPress={() => close('reject')} style={[styles.btn, styles.btnDanger]}>
              <Text style={[styles.btnText, styles.btnDangerText]}>{busy ? 'Saving…' : 'Reject'}</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <View style={styles.closedBox}>
          <Text style={styles.closedNote}><Text style={styles.bold}>Note to student: </Text>{report.resolution || '—'}</Text>
          <Text style={styles.meta}>Closed by {report.resolved_by?.full_name || 'an admin'}{report.resolved_at ? ` on ${formatDateTime(report.resolved_at)}` : ''}</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  reporter: { color: colors.primaryDark, fontSize: 14, fontWeight: '700', flex: 1 },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  badgeAmber: { backgroundColor: colors.amberSoft, color: colors.amberStrong },
  badgeGreen: { backgroundColor: colors.successSoft, color: colors.successDeep },
  badgeGrey: { backgroundColor: colors.surfaceAlt, color: colors.muted },
  meta: { color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  reason: { color: colors.textBody, fontSize: 13, marginTop: 10, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: colors.amber, lineHeight: 19 },
  preview: { backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 12, marginTop: 12 },
  stem: { color: colors.primaryDark, fontSize: 14, fontWeight: '600', marginTop: 6, marginBottom: 6, lineHeight: 20 },
  option: { color: colors.textBody, fontSize: 13, marginTop: 3, lineHeight: 18 },
  optionRight: { color: colors.success, fontWeight: '700' },
  link: { color: colors.brand, fontSize: 13, fontWeight: '700', marginTop: 10 },
  label: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', marginTop: 14 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: colors.primaryDark, fontSize: 14, marginTop: 8, minHeight: 64, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  counter: { color: colors.muted, fontSize: 11, marginTop: 4 },
  error: { color: colors.danger, fontSize: 12, marginTop: 4 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  btnDanger: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  btnText: { color: colors.primaryDark, fontSize: 12, fontWeight: '700' },
  btnDangerText: { color: colors.danger },
  closedBox: { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  closedNote: { color: colors.textBody, fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '700', color: colors.primaryDark },
});
