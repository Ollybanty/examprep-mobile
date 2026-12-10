import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import FigmaInput from '../components/FigmaInput';
import FigmaButton from '../components/FigmaButton';
import { errorText, reportsAPI } from '../services/api';

const REASON_MAX = 1000;

export default function ErrorReportingScreen({ navigation, route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  // The server hides a reported question until an admin reviews it
  const questionId = route?.params?.questionId || null;
  const questionText = route?.params?.questionText || '';
  const [issue, setIssue] = useState('');
  const [details, setDetails] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  // The server takes one reason of up to 1000 characters
  const reason = [issue.trim(), details.trim()].filter(Boolean).join('. ');

  const submit = async () => {
    if (!questionId || sent) return;
    if (!reason) { setError('Tell us what is wrong with this question.'); return; }
    if (reason.length > REASON_MAX) { setError(`Keep the report under ${REASON_MAX} characters. It is ${reason.length} now.`); return; }
    setError('');
    setLoading(true);
    try {
      await reportsAPI.reportQuestion(questionId, reason);
      setSent(true);
      Alert.alert('Reported', "Thanks for reporting this. We'll email you when an admin has looked at it.", [{ text: 'OK', onPress: () => navigation.goBack() }]);
    } catch (e) {
      setError(errorText(e, 'Could not send the report. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.iconWrap}><Ionicons name="warning" size={34} color={colors.amber} /></View>
      <Text style={styles.title}>Report an Issue</Text>
      {questionId ? (
        <>
          <Text style={styles.subtext}>Report this question so an admin can review it.</Text>
          {questionText ? <Text style={styles.question} numberOfLines={4}>{questionText}</Text> : null}
          <FigmaInput label="Issue" value={issue} onChangeText={setIssue} placeholder="For example, the marked answer is wrong" maxLength={REASON_MAX} testID="report-issue" />
          <FigmaInput label="Details (optional)" value={details} onChangeText={setDetails} placeholder="Add more details" multiline maxLength={REASON_MAX} testID="report-details" />
          <Text style={styles.counter}>{reason.length}/{REASON_MAX}</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {sent ? <Text style={styles.sent} testID="report-sent">Reported. Thank you.</Text> : null}
          <FigmaButton title={sent ? 'Reported' : 'Submit Report'} onPress={submit} loading={loading} disabled={sent} style={{ marginTop: 8 }} testID="report-submit" />
        </>
      ) : (
        <Text style={styles.subtext}>To report a wrong question or answer, open it from your results and tap Report under the question.</Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  iconWrap: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 20, marginBottom: 16 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 8, textAlign: 'center' },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 20, textAlign: 'center' },
  question: { color: colors.primaryDark, fontSize: 14, lineHeight: 21, backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 12, marginBottom: 16 },
  counter: { color: colors.faint, fontSize: 11, textAlign: 'right', marginBottom: 8 },
  error: { color: colors.danger, fontSize: 13, textAlign: 'center', marginBottom: 8 },
  sent: { color: colors.success, fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 8 },
});
