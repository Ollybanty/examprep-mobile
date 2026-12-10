import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useScreenTheme } from '../theme';
import { adminAPI, catalogAPI, unwrapList, unwrap, errorText, errorCode } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import { formatDateTime, plural } from '../services/teacher';
import { CSV_COLUMNS, LIMITS, NEXT_STATUS, SOURCE_NAMES, STATUS_BUTTONS, STATUS_CONFIRM, STATUS_NAMES } from '../services/adminQuestion';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import { PageSkeleton } from '../components/Skeleton';

const LETTERS = ['A', 'B', 'C', 'D'];
const EMPTY_OPTS = { A: '', B: '', C: '', D: '' };
const CSV_EXAMPLE = 'JAMB,Physics,Motion,2019,"A car travels 100 m in 5 seconds. What is its average speed?",10 m/s,20 m/s,25 m/s,500 m/s,B,"Speed is distance over time, so 100 / 5 = 20 m/s."';
const CSV_HEADER = CSV_COLUMNS.replace(/ /g, '');

const optionsOf = (q) => {
  const out = { ...EMPTY_OPTS };
  (q?.options || []).forEach((o) => { if (o?.label && out[o.label] !== undefined) out[o.label] = o.text || ''; });
  return out;
};

// Messages for the codes the draft explanation route can send back
function aiErrorMessage(err) {
  const code = errorCode(err);
  if (code === 'AI_NOT_CONFIGURED') return 'AI drafting is not set up on this server yet. Write the explanation yourself for now.';
  if (code === 'AI_LIMIT_REACHED' || code === 'AI_UNAVAILABLE') return errorText(err);
  if (!err?.response) return 'Could not reach the server. Check your connection and try again.';
  return errorText(err, 'The AI could not draft an explanation right now. Write it yourself or try again later.');
}

export default function AdminQuestionScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const passed = route.params?.question || null;
  const questionId = passed?._id || route.params?.id || null;
  const editing = Boolean(questionId);

  const [question, setQuestion] = useState(passed);
  const [versions, setVersions] = useState([]);
  const [loadingQ, setLoadingQ] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState(idOf(passed?.exam) || '');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState(idOf(passed?.subject) || '');
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState(idOf(passed?.topic) || '');
  const [year, setYear] = useState(passed?.year ? String(passed.year) : '');
  const [stem, setStem] = useState(passed?.stem_text || '');
  const [opts, setOpts] = useState(() => optionsOf(passed));
  const [correct, setCorrect] = useState(passed?.correct_option || 'A');
  const [explanation, setExplanation] = useState(passed?.explanation_text || '');
  const [reason, setReason] = useState('');
  const [csv, setCsv] = useState('');
  const [csvResult, setCsvResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState(null); // { kind: 'error' | 'warning' | 'info', text }

  // A question students have seen keeps its exam and subject
  const locked = Boolean(question?.first_published_at);

  const fill = (q) => {
    setExamId(idOf(q.exam) || '');
    setSubjectId(idOf(q.subject) || '');
    setTopicId(idOf(q.topic) || '');
    setYear(q.year ? String(q.year) : '');
    setStem(q.stem_text || '');
    setOpts(optionsOf(q));
    setCorrect(q.correct_option || 'A');
    setExplanation(q.explanation_text || '');
  };

  const loadQuestion = useCallback(async () => {
    if (!questionId) return;
    setLoadingQ(true); setLoadError('');
    try {
      const data = unwrap(await adminAPI.question(questionId));
      if (data?.question) { setQuestion(data.question); fill(data.question); }
      setVersions(Array.isArray(data?.versions) ? data.versions : []);
    } catch (e) {
      setLoadError(errorText(e, 'Could not load this question.'));
    } finally { setLoadingQ(false); }
  }, [questionId]);

  useEffect(() => { loadQuestion(); }, [loadQuestion]);

  useEffect(() => {
    catalogAPI.exams().then((res) => {
      const list = unwrapList(res, 'exams');
      setExams(list);
      if (!editing && list[0]) setExamId((cur) => cur || idOf(list[0]) || '');
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!examId) { setSubjects([]); return; }
    catalogAPI.subjects(examId)
      .then((res) => {
        const list = unwrapList(res, 'subjects');
        setSubjects(list);
        if (!editing && list[0]) setSubjectId((cur) => cur || idOf(list[0]) || '');
      })
      .catch(() => setSubjects([]));
  }, [examId]);

  useEffect(() => {
    if (!subjectId) { setTopics([]); return; }
    catalogAPI.topics(subjectId)
      .then((res) => setTopics(unwrapList(res, 'topics')))
      .catch(() => setTopics([]));
  }, [subjectId]);

  const topicName = (id) => {
    if (!id) return 'No topic';
    const found = topics.find((t) => String(idOf(t)) === String(idOf(id)));
    return found ? nameOf(found) : 'Topic not listed';
  };

  const Chip = ({ active, label, onPress, disabled, testID }) => (
    <TouchableOpacity testID={testID} disabled={disabled} style={[styles.chip, active && styles.chipActive, disabled && !active && styles.chipOff]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  const draftWithAi = async () => {
    setAiBusy(true); setAiNote(null);
    try {
      const res = await adminAPI.draftExplanation(questionId);
      const data = unwrap(res);
      if (data.explanation) setExplanation(String(data.explanation).slice(0, LIMITS.explanation));
      if (data.suggested_topic?._id && !topicId) setTopicId(data.suggested_topic._id);
      const note = data.warning
        ? { kind: 'warning', text: data.warning }
        : { kind: 'info', text: res?.data?.message || 'Draft ready. Check it, edit it if needed, then save.' };
      setAiNote(note);
      Alert.alert(data.warning ? 'Check the answer key' : 'Draft ready', note.text);
    } catch (e) {
      const text = aiErrorMessage(e);
      // Shown on the screen too, so the message stays after the popup closes
      setAiNote({ kind: 'error', text });
      Alert.alert('AI unavailable', text);
    } finally { setAiBusy(false); }
  };

  const validate = () => {
    if (!examId || !subjectId) return 'Pick an exam and a subject first.';
    if (!stem.trim()) return 'Enter the question.';
    if (stem.trim().length > LIMITS.stem) return `The question must be at most ${LIMITS.stem} characters.`;
    if (!opts.A.trim() || !opts.B.trim()) return 'Options A and B are required.';
    const long = LETTERS.find((l) => opts[l].trim().length > LIMITS.option);
    if (long) return `Option ${long} must be at most ${LIMITS.option} characters.`;
    if (!opts[correct]?.trim()) return 'The correct option needs text.';
    if (explanation.trim().length > LIMITS.explanation) return `The explanation must be at most ${LIMITS.explanation} characters.`;
    if (year && (Number(year) < 1970 || Number(year) > new Date().getFullYear())) return `Year must be between 1970 and ${new Date().getFullYear()}.`;
    if (reason.trim().length > LIMITS.reason) return `The reason must be at most ${LIMITS.reason} characters.`;
    return '';
  };

  const submit = async () => {
    const problem = validate();
    if (problem) return Alert.alert('Check the question', problem);
    const options = LETTERS.filter((l) => opts[l].trim()).map((l) => ({ label: l, text: opts[l].trim() }));
    const payload = {
      stem_text: stem.trim(),
      options,
      correct_option: correct,
      explanation_text: explanation.trim(),
    };
    if (editing) {
      // null clears the topic or year on the server
      payload.topic_id = topicId || null;
      payload.year = year ? Number(year) : null;
      if (!locked) { payload.exam_id = examId; payload.subject_id = subjectId; }
      if (locked && reason.trim()) payload.reason = reason.trim();
    } else {
      payload.exam_id = examId;
      payload.subject_id = subjectId;
      if (topicId) payload.topic_id = topicId;
      if (year) payload.year = Number(year);
    }
    setBusy(true);
    try {
      if (editing) {
        const res = await adminAPI.updateQuestion(questionId, payload);
        setReason('');
        await loadQuestion();
        Alert.alert('Question saved', res?.data?.message || 'Your changes are saved.');
      } else {
        const res = await adminAPI.createQuestion(payload);
        const created = unwrap(res)?.question;
        Alert.alert('Question saved as draft', 'It stays a draft until it is reviewed and published.', [{
          text: 'OK',
          onPress: () => (created?._id && navigation.replace ? navigation.replace('AdminQuestion', { question: created }) : navigation.goBack()),
        }]);
      }
    } catch (e) {
      Alert.alert('Could not save question', errorText(e));
    } finally { setBusy(false); }
  };

  const changeStatus = (next) => {
    const c = STATUS_CONFIRM[next];
    Alert.alert(c.title, c.text, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: STATUS_BUTTONS[next],
        onPress: async () => {
          setStatusBusy(next);
          try {
            const res = await adminAPI.questionStatus(questionId, next);
            const updated = unwrap(res)?.question;
            if (updated) setQuestion(updated);
            Alert.alert('Status changed', res?.data?.message || `Question is now ${next}.`);
          } catch (e) {
            Alert.alert('Could not change status', errorText(e));
          } finally { setStatusBusy(''); }
        },
      },
    ]);
  };

  const pickCsv = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel'], copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 2 * 1024 * 1024) return Alert.alert('File too big', 'The file must be 2 MB or less.');
      let text = '';
      if (Platform.OS === 'web') {
        text = await (await fetch(asset.uri)).text();
      } else {
        const FS = await import('expo-file-system/legacy').catch(() => import('expo-file-system'));
        text = await FS.readAsStringAsync(asset.uri);
      }
      if (text) {
        setCsv(text);
        setCsvResult(null);
        Alert.alert('CSV loaded', `${asset.name || 'File'} loaded. Tap Import CSV to upload.`);
      }
    } catch (_) {
      Alert.alert('Could not read file', 'Paste the CSV in the box below instead.');
    }
  };

  const uploadCsv = async () => {
    const text = csv.trim();
    if (!text) return Alert.alert('CSV required', 'Pick a CSV file or paste the rows first, with the header row on top.');
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return Alert.alert('No questions yet', 'Add at least one question row under the header row.');
    setCsvBusy(true); setCsvResult(null);
    try {
      const res = await adminAPI.bulkQuestions(csv);
      const data = unwrap(res);
      setCsvResult({
        message: res?.data?.message || '',
        imported: Number(data?.imported) || 0,
        failed: Number(data?.failed) || 0,
        errors: Array.isArray(data?.errors) ? data.errors : [],
      });
      if (Number(data?.imported)) setCsv('');
    } catch (e) {
      setCsvResult({ message: errorText(e, 'Check the CSV header and try again.'), imported: 0, failed: 0, errors: [], failedWhole: true });
    } finally { setCsvBusy(false); }
  };

  const Counter = ({ value, max }) => <Text style={[styles.counter, value.length > max && styles.counterOver]}>{value.length}/{max}</Text>;

  if (editing && loadingQ && !question) {
    return <View style={styles.container}><PageSkeleton cards={4} /></View>;
  }

  const nextStatuses = editing && question?.status ? NEXT_STATUS[question.status] || [] : [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>{editing ? 'Edit Question' : 'New Question'}</Text>
      {editing && question ? (
        <Text style={styles.subtext}>
          {[STATUS_NAMES[question.status] || question.status, `Version ${question.version || 1}`, SOURCE_NAMES[question.source] || question.source, question.created_at ? `Added ${formatDateTime(question.created_at)}` : ''].filter(Boolean).join('  ·  ')}
        </Text>
      ) : <Text style={styles.subtext}>Saved as a draft. Review and publish it from Exam Management.</Text>}
      {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}

      {editing && question?.status === 'flagged' ? (
        <View style={[styles.note, styles.noteWarning]}>
          <Text style={styles.noteText}>A student reported this question, so it is hidden from students. Fix it if needed, then close the report or publish it again.</Text>
        </View>
      ) : null}

      {nextStatuses.length ? (
        <View style={styles.statusRow}>
          {nextStatuses.map((next) => (
            <TouchableOpacity key={next} testID={`editor-status-${next}`} disabled={Boolean(statusBusy)} onPress={() => changeStatus(next)} style={[styles.statusBtn, next === 'draft' && styles.statusBtnDanger]}>
              <Text style={[styles.statusBtnText, next === 'draft' && styles.statusBtnDangerText]}>{statusBusy === next ? 'Saving…' : STATUS_BUTTONS[next]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text style={styles.label}>Exam</Text>
      <View style={styles.chipRow}>{exams.map((e) => (
        <Chip key={idOf(e)} testID={`editor-exam-${idOf(e)}`} disabled={locked} active={String(examId) === String(idOf(e))} label={nameOf(e)}
          onPress={() => { if (String(examId) !== String(idOf(e))) { setExamId(idOf(e)); setSubjectId(''); setTopicId(''); } }} />
      ))}</View>

      <Text style={styles.label}>Subject</Text>
      <View style={styles.chipRow}>{subjects.map((s) => (
        <Chip key={idOf(s)} testID={`editor-subject-${idOf(s)}`} disabled={locked} active={String(subjectId) === String(idOf(s))} label={nameOf(s)}
          onPress={() => { if (String(subjectId) !== String(idOf(s))) { setSubjectId(idOf(s)); setTopicId(''); } }} />
      ))}</View>
      {locked ? <Text style={styles.hint}>Exam and subject are locked because students have already seen this question. Make a new question to use another subject.</Text> : null}

      {topics.length ? (<>
        <Text style={styles.label}>Topic (needed to publish)</Text>
        <View style={styles.chipRow}>
          <Chip active={!topicId} label="No topic" onPress={() => setTopicId('')} />
          {topics.map((t) => <Chip key={idOf(t)} active={String(topicId) === String(idOf(t))} label={nameOf(t)} onPress={() => setTopicId(idOf(t))} />)}
        </View>
      </>) : null}

      <FigmaInput testID="editor-year" label="Year (optional)" value={year} onChangeText={(v) => setYear(v.replace(/[^\d]/g, '').slice(0, 4))} placeholder="e.g. 2024" keyboardType="number-pad" />
      <FigmaInput testID="editor-stem" label="Question" value={stem} onChangeText={setStem} placeholder="What is the SI unit of force?" multiline maxLength={LIMITS.stem} style={styles.tight} />
      <Counter value={stem} max={LIMITS.stem} />
      {LETTERS.map((l) => (
        <View key={l}>
          <FigmaInput testID={`editor-option-${l.toLowerCase()}`} label={`Option ${l}${l === 'C' || l === 'D' ? ' (optional)' : ''}`} value={opts[l]} onChangeText={(v) => setOpts((s) => ({ ...s, [l]: v }))} placeholder={`Option ${l} text`} multiline maxLength={LIMITS.option} style={styles.tight} />
          <Counter value={opts[l]} max={LIMITS.option} />
        </View>
      ))}

      <Text style={styles.label}>Correct answer</Text>
      <View style={styles.chipRow}>{LETTERS.map((l) => <Chip key={l} testID={`editor-correct-${l.toLowerCase()}`} active={correct === l} label={l} onPress={() => setCorrect(l)} />)}</View>

      <FigmaInput testID="editor-explanation" label="Explanation (needed to publish)" value={explanation} onChangeText={setExplanation} placeholder="Why this answer is correct" multiline maxLength={LIMITS.explanation} style={styles.tight} />
      <Counter value={explanation} max={LIMITS.explanation} />
      {editing ? <FigmaButton testID="editor-ai-draft" variant="secondary" title="Draft explanation with AI" onPress={draftWithAi} loading={aiBusy} style={{ marginBottom: 10 }} /> : null}
      {aiNote ? (
        <View testID="editor-ai-note" style={[styles.note, aiNote.kind === 'error' ? styles.noteError : aiNote.kind === 'warning' ? styles.noteWarning : styles.noteInfo]}>
          <Text style={styles.noteText}>{aiNote.text}</Text>
        </View>
      ) : null}

      {editing && locked ? (<>
        <FigmaInput testID="editor-reason" label="Why are you changing it? (optional)" value={reason} onChangeText={setReason} placeholder="e.g. The answer key was wrong" maxLength={LIMITS.reason} style={styles.tight} />
        <Text style={styles.hint}>Students have seen this question, so saving a change keeps the old one in the version history with this reason.</Text>
      </>) : null}

      <FigmaButton testID="editor-save" title={editing ? 'Save changes' : 'Save as draft'} onPress={submit} loading={busy} style={{ marginTop: 8 }} />

      {editing ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Version history</Text>
          {versions.length === 0 ? (
            <Text style={styles.cardMeta}>No earlier versions. Edits after the first publish are saved here.</Text>
          ) : versions.map((v) => {
            const s = v.snapshot || {};
            return (
              <View key={v._id || v.version} style={styles.version}>
                <Text style={styles.versionTitle}>Version {v.version}</Text>
                <Text style={styles.cardMeta}>Changed by {v.edited_by?.full_name || 'an admin'} on {formatDateTime(v.created_at)}</Text>
                {v.reason ? <Text style={styles.versionText}><Text style={styles.bold}>Reason: </Text>{v.reason}</Text> : null}
                <Text style={styles.versionText}>{s.stem_text}</Text>
                {(s.options || []).map((o) => {
                  const right = o.label === s.correct_option;
                  return <Text key={o.label} style={[styles.versionOption, right && styles.optionRight]}>{o.label}. {o.text}{right ? '  (correct)' : ''}</Text>;
                })}
                <Text style={styles.cardMeta}>Topic: {topicName(s.topic)}{s.year ? `  ·  Year ${s.year}` : ''}</Text>
                {s.explanation_text ? <Text style={styles.cardMeta}>{s.explanation_text}</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {!editing ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bulk import (CSV)</Text>
          <Text style={styles.cardMeta}>The first row must be the header with these columns: {CSV_COLUMNS}.</Text>
          <Text style={styles.cardMeta}>Exam and subject use their names, like JAMB and Physics. topic, year, option_c, option_d and explanation_text can be empty. correct_option is A, B, C or D. Up to 500 rows and 2 MB. Good rows are saved as drafts, bad rows are listed below with their row number.</Text>
          <View style={styles.csvBtns}>
            <FigmaButton testID="csv-pick" title="Pick CSV file" onPress={pickCsv} style={{ flex: 1 }} />
            <FigmaButton testID="csv-template" variant="secondary" title="Fill in template" onPress={() => { setCsv(`${CSV_HEADER}\n${CSV_EXAMPLE}\n`); setCsvResult(null); }} style={{ flex: 1 }} />
          </View>
          <FigmaInput testID="csv-text" label="CSV content" value={csv} onChangeText={(v) => { setCsv(v); setCsvResult(null); }} placeholder={`${CSV_HEADER}\n${CSV_EXAMPLE}`} multiline />
          <FigmaButton testID="csv-import" title="Import CSV" onPress={uploadCsv} loading={csvBusy} />

          {csvResult ? (
            <View testID="csv-result" style={styles.csvResult}>
              {csvResult.failedWhole ? (
                <Text style={styles.errorText}>{csvResult.message}</Text>
              ) : (<>
                <View style={styles.countRow}>
                  <View style={styles.countBox}><Text style={styles.countValue}>{csvResult.imported}</Text><Text style={styles.cardMeta}>Imported as drafts</Text></View>
                  <View style={styles.countBox}><Text style={[styles.countValue, csvResult.failed ? { color: colors.danger } : null]}>{csvResult.failed}</Text><Text style={styles.cardMeta}>Rows skipped</Text></View>
                </View>
                {csvResult.message ? <Text style={styles.cardMeta}>{csvResult.message}</Text> : null}
                {csvResult.errors.length ? csvResult.errors.map((e, i) => (
                  <View key={`${e.row}-${i}`} style={styles.errRow}>
                    <Text style={styles.errRowNum}>Row {e.row}</Text>
                    <Text style={styles.errRowText}>{e.message}</Text>
                  </View>
                )) : <Text style={styles.cardMeta}>Every row was imported.</Text>}
                {csvResult.imported ? (
                  <TouchableOpacity testID="csv-view-drafts" onPress={() => navigation.navigate('ExamManagement', { status: 'draft' })}>
                    <Text style={styles.link}>See the {plural(csvResult.imported, 'new draft')}</Text>
                  </TouchableOpacity>
                ) : null}
              </>)}
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  center: { alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  tight: { marginBottom: 4 },
  counter: { color: colors.muted, fontSize: 11, textAlign: 'right', marginBottom: 10 },
  counterOver: { color: colors.danger, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipOff: { opacity: 0.4 },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  statusBtn: { borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  statusBtnDanger: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  statusBtnText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  statusBtnDangerText: { color: colors.danger },
  note: { borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1 },
  noteInfo: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  noteWarning: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  noteError: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  noteText: { color: colors.textBody, fontSize: 13, lineHeight: 19 },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  card: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, marginTop: 24 },
  cardTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  cardMeta: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  version: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 10 },
  versionTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  versionText: { color: colors.textBody, fontSize: 13, lineHeight: 19, marginTop: 6 },
  versionOption: { color: colors.textBody, fontSize: 13, marginTop: 3 },
  optionRight: { color: colors.success, fontWeight: '700' },
  bold: { fontWeight: '700', color: colors.primaryDark },
  csvBtns: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 12 },
  csvResult: { marginTop: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  countRow: { flexDirection: 'row', gap: 10 },
  countBox: { flex: 1, backgroundColor: colors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.line },
  countValue: { fontSize: 22, fontWeight: '700', color: colors.primaryDark },
  errRow: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface, borderRadius: 10, padding: 10, marginTop: 8, borderWidth: 1, borderColor: colors.line },
  errRowNum: { color: colors.primaryDark, fontWeight: '700', fontSize: 12, width: 56 },
  errRowText: { color: colors.textBody, fontSize: 12, flex: 1, lineHeight: 17 },
  link: { color: colors.brand, fontSize: 13, fontWeight: '700', marginTop: 12 },
});
