import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { bookmarksAPI, catalogAPI, errorText, questionsAPI, unwrap, unwrapList } from '../services/api';
import { examIdOf, idOf, nameOf, selectedSubjectIds } from '../services/ui';
import { pagesOf } from '../services/studentStats';
import { Pager, Pills, QuestionCard } from '../components/studentUi';
import BackButton from '../components/BackButton';
import { Skeleton, Bone, PageSkeleton } from '../components/Skeleton';

const PAGE_SIZE = 10;

export default function QuestionBankScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState(String(examIdOf(user) || ''));
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [years, setYears] = useState([]);
  const [year, setYear] = useState('');
  const [page, setPage] = useState(1);
  const [questions, setQuestions] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const requestId = useRef(0);

  useEffect(() => {
    catalogAPI.exams()
      .then((res) => {
        const list = unwrapList(res, 'exams');
        setExams(list);
        setExamId((current) => current || String(list[0]?._id || ''));
      })
      .catch((err) => { setError(errorText(err, 'Could not load exams.')); setLoading(false); });
  }, []);

  // The student's own subjects, as the web does. An exam they did not pick shows all its subjects.
  useEffect(() => {
    if (!examId) return undefined;
    let active = true;
    catalogAPI.subjects(examId)
      .then((res) => {
        if (!active) return;
        const all = unwrapList(res, 'subjects');
        const mine = selectedSubjectIds(user).map(String);
        const picked = all.filter((s) => mine.includes(String(s._id)));
        const list = picked.length ? picked : all;
        setSubjects(list);
        setSubjectId((current) => (list.some((s) => String(s._id) === current) ? current : String(list[0]?._id || '')));
        if (!list.length) setLoading(false);
      })
      .catch((err) => { if (active) { setSubjects([]); setLoading(false); setError(errorText(err, 'Could not load subjects.')); } });
    return () => { active = false; };
  }, [examId, user]);

  useEffect(() => {
    setTopics([]);
    setYears([]);
    if (!examId || !subjectId) return undefined;
    let active = true;
    catalogAPI.topics(subjectId).then((res) => { if (active) setTopics(unwrapList(res, 'topics')); }).catch(() => {});
    catalogAPI.years(examId, subjectId)
      .then((res) => { if (active) setYears([...new Set(unwrapList(res, 'years').map(String).filter(Boolean))]); })
      .catch(() => {});
    return () => { active = false; };
  }, [examId, subjectId]);

  const load = useCallback(async () => {
    if (!examId || !subjectId) return;
    const mine = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const params = { exam_id: examId, subject_id: subjectId, page, limit: PAGE_SIZE };
      if (topicId) params.topic_id = topicId;
      if (year) params.year = Number(year);
      const res = await questionsAPI.list(params);
      if (mine !== requestId.current) return;
      const info = pagesOf(res?.data?.pagination, PAGE_SIZE);
      setQuestions(unwrapList(res, 'questions'));
      setTotal(info.total);
      setPages(info.pages);
    } catch (err) {
      if (mine !== requestId.current) return;
      setQuestions([]);
      setError(errorText(err, 'Could not load questions.'));
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }, [examId, subjectId, topicId, year, page]);

  useEffect(() => { load(); }, [load]);

  // A new exam or subject clears the topic and year, since those belong to the old one
  const pickExam = (value) => { setPage(1); setTopicId(''); setYear(''); setExamId(String(value)); };
  const pickSubject = (value) => { setPage(1); setTopicId(''); setYear(''); setSubjectId(String(value)); };
  const pickTopic = (value) => { setPage(1); setTopicId(String(value)); };
  const pickYear = (value) => { setPage(1); setYear(String(value)); };

  const toggleBookmark = async (q) => {
    setBusyId(q._id);
    try {
      const { bookmarked } = unwrap(await bookmarksAPI.toggle(q._id));
      setQuestions((list) => list.map((item) => (item._id === q._id ? { ...item, is_bookmarked: Boolean(bookmarked) } : item)));
    } catch (err) {
      Alert.alert('Bookmark not saved', errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const practise = (q) => {
    navigation.navigate('Practice', {
      examId: idOf(q.exam) || examId,
      subjectId: idOf(q.subject) || subjectId,
      topicId: idOf(q.topic),
      subjectName: nameOf(q.subject),
      topicName: nameOf(q.topic),
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>QUESTION BANK</Text>
      <Text style={styles.title}>Question bank</Text>
      <Text style={styles.subtext}>Browse past questions. Answers only show when you practise.</Text>

      {exams.length > 1 ? (
        <>
          <Text style={styles.label}>Exam</Text>
          <Pills options={exams.map((e) => ({ value: e._id, label: e.name || e.code }))} value={examId} onChange={pickExam} testIDPrefix="qb-exam" />
        </>
      ) : null}

      <Text style={styles.label}>Subject</Text>
      <Pills options={subjects.map((s) => ({ value: s._id, label: s.name }))} value={subjectId} onChange={pickSubject} testIDPrefix="qb-subject" />

      <Text style={styles.label}>Topic</Text>
      <Pills options={[{ value: '', label: 'All topics' }, ...topics.map((t) => ({ value: t._id, label: t.name }))]} value={topicId} onChange={pickTopic} testIDPrefix="qb-topic" />

      {years.length ? (
        <>
          <Text style={styles.label}>Year</Text>
          <Pills options={[{ value: '', label: 'All years' }, ...years.map((y) => ({ value: y, label: y }))]} value={year} onChange={pickYear} testIDPrefix="qb-year" />
        </>
      ) : null}

      {loading ? <Skeleton testID="qb-total-loading"><Bone width={110} height={14} style={{ marginVertical: 4 }} /></Skeleton> : <Text style={styles.total} testID="qb-total">{`${total} question${total === 1 ? '' : 's'}`}</Text>}

      {error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text></View> : null}

      {loading ? (
        <PageSkeleton heading={false} cards={3} style={{ marginTop: 12 }} />
      ) : questions.length === 0 && !error ? (
        <View style={styles.empty}>
          <Ionicons name="search-outline" size={36} color={colors.primaryMid} />
          <Text style={styles.emptyText}>No questions match these filters.</Text>
        </View>
      ) : (
        questions.map((q, i) => (
          <QuestionCard
            key={q._id}
            question={q}
            heading={[`Question ${(page - 1) * PAGE_SIZE + i + 1}`, q.topic ? nameOf(q.topic) : null, q.year || null].filter(Boolean).join(' · ')}
            bookmarked={q.is_bookmarked}
            busy={busyId === q._id}
            onBookmark={() => toggleBookmark(q)}
            onReport={() => navigation.navigate('ErrorReport', { questionId: q._id, questionText: q.stem_text })}
            onPractise={idOf(q.topic) ? () => practise(q) : null}
          />
        ))
      )}

      <Pager page={page} pages={pages} onChange={setPage} disabled={loading} testIDPrefix="qb-page" />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 8 },
  label: { color: colors.primaryDark, fontSize: 13, fontWeight: '700', marginTop: 12, marginBottom: 8 },
  total: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 16, marginBottom: 10 },
  notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 12 },
  noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  emptyText: { color: colors.muted, textAlign: 'center', marginTop: 8 },
});
