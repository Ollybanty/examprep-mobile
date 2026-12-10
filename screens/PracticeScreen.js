import React, { useState, useContext, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { catalogAPI, errorCode, errorText, sessionAPI, unwrap, unwrapList } from '../services/api';
import { confirmAction, examIdOf, idOf, nameOf, optionRows } from '../services/ui';
import { fetchUsage, isProUser, isQuotaError, subjectUsage } from '../services/usageLimits';
import {
  PRACTICE_MAX_QUESTIONS,
  SESSION_FINISHED_CODES,
  finishPracticeMessage,
  optionText,
  parseQuestionCount,
} from '../services/sessionReview';
import { fetchBookmarkedIds, showQuotaAlert } from '../services/sessionActions';
import FigmaButton from '../components/FigmaButton';
import SessionQuestionActions from '../components/sessionQuestionActions';

const COUNT_CHOICES = [10, 20, 30, 50];

// What the server sends back once a practice answer is saved, or on a resumed session
const feedbackFrom = (q) => ({ isCorrect: q.is_correct, correctAnswer: q.correct_option, explanation: q.explanation_text });

export default function PracticeScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user, setSessionActive } = useContext(AuthContext);
  const params = route.params || {};
  const initialTopicId = params.topicId || null;
  const lockedSelection = Boolean(params.subjectId && params.topicId) || Boolean(params.assignmentId);

  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [examId, setExamId] = useState(params.examId || examIdOf(user));
  const [subjectId, setSubjectId] = useState(params.subjectId || null);
  const [topicId, setTopicId] = useState(initialTopicId);
  const [topics, setTopics] = useState([]);
  const [years, setYears] = useState([]);
  const [year, setYear] = useState(null);
  const [countText, setCountText] = useState(String(params.questionCount || 10));
  const [weakTopics, setWeakTopics] = useState(Boolean(params.weakTopics));
  const [todayUsage, setTodayUsage] = useState(null);
  const [questions, setQuestions] = useState([]);

  // Tells App.js to hide the tab bar in Focus Mode, only while this screen is the one showing.
  // The tab stays loaded after a practice, so going to the result or Home must bring the tabs back.
  const isFocused = useIsFocused();
  useEffect(() => {
    setSessionActive?.(isFocused && questions.length > 0);
  }, [isFocused, questions.length, setSessionActive]);
  useEffect(() => () => setSessionActive?.(false), [setSessionActive]);
  const [sessionId, setSessionId] = useState(null);
  const [sessionSubjectId, setSessionSubjectId] = useState(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState({});
  const [feedbackById, setFeedbackById] = useState({});
  const [bookmarked, setBookmarked] = useState({});
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const returningFromResult = useRef(false);
  const assignmentMode = Boolean(params.assignmentId);
  const questionCount = parseQuestionCount(countText);

  // "Practice again" from the result sends a subject to this already open tab
  useEffect(() => {
    if (params.examId) setExamId(params.examId);
    if (params.subjectId) setSubjectId(params.subjectId);
  }, [params.examId, params.subjectId]);

  const loadTodayLeft = useCallback(() => {
    if (isProUser(user) || !examId || !subjectId) { setTodayUsage(null); return; }
    fetchUsage(examId)
      .then((usage) => {
        const row = subjectUsage(usage, subjectId);
        setTodayUsage(row && row.limit != null ? { remaining: row.remaining, limit: row.limit } : null);
      })
      .catch(() => setTodayUsage(null));
  }, [user, examId, subjectId]);
  useEffect(() => { loadTodayLeft(); }, [loadTodayLeft]);

  useEffect(() => {
    catalogAPI.exams().then((res) => {
      const list = unwrapList(res, 'exams');
      setExams(list);
      setExamId((current) => current || list[0]?._id || null);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!examId) return;
    catalogAPI.subjects(examId).then((res) => setSubjects(unwrapList(res, 'subjects'))).catch(() => setSubjects([]));
  }, [examId]);

  useEffect(() => {
    setTopicId(initialTopicId);
    setTopics([]);
    if (!subjectId) return;
    catalogAPI.topics(subjectId).then((res) => setTopics(unwrapList(res, 'topics'))).catch(() => setTopics([]));
  }, [subjectId, initialTopicId]);

  // The tab stays mounted, so "Practise weak topics" from another screen arrives as a new param
  useEffect(() => {
    if (params.weakTopics) { setWeakTopics(true); setTopicId(null); }
  }, [params.weakTopics]);

  useEffect(() => {
    setYear(params.year || null);
    setYears([]);
    if (!examId || !subjectId) return undefined;
    let active = true;
    catalogAPI.years(examId, subjectId).then((res) => {
      if (!active) return;
      const list = unwrapList(res, 'years');
      setYears([...new Set(list.map(String).filter(Boolean))]);
    }).catch(() => {});
    return () => { active = false; };
  }, [examId, subjectId]);

  const begin = ({ list, id, subject }) => {
    const saved = list.filter((q) => q.selected_option);
    const firstOpen = list.findIndex((q) => !q.selected_option);
    setQuestions(list);
    setSessionId(id);
    setSessionSubjectId(idOf(subject) || null);
    setCurrentQ(firstOpen >= 0 ? firstOpen : list.length - 1);
    setAnswers(Object.fromEntries(saved.map((q) => [q._id, q.selected_option])));
    setFeedbackById(Object.fromEntries(saved.filter((q) => q.correct_option).map((q) => [q._id, feedbackFrom(q)])));
    setFinishing(false);
    fetchBookmarkedIds()
      .then((ids) => setBookmarked(Object.fromEntries([...ids].map((qid) => [qid, true]))))
      .catch(() => setBookmarked({}));
  };
  const resetToSetup = useCallback(() => {
    setQuestions([]); setSessionId(null); setSessionSubjectId(null); setCurrentQ(0); setAnswers({});
    setFeedbackById({}); setChecking(false); setLoading(false); setFinishing(false);
  }, []);
  // Only coming back from the result resets the screen. Switching tabs keeps the session.
  useFocusEffect(useCallback(() => {
    if (returningFromResult.current) { resetToSetup(); returningFromResult.current = false; }
    loadTodayLeft();
  }, [resetToSetup, loadTodayLeft]));

  const showResult = (id, result) => {
    returningFromResult.current = true;
    navigation.navigate('Result', { sessionId: id, ...(result ? { result } : {}) });
  };

  const openSession = async (id) => {
    setLoading(true);
    try {
      const session = unwrap(await sessionAPI.get(id)).session;
      if (!session || session.status !== 'in_progress') {
        showResult(id);
        return;
      }
      begin({ list: session.questions || [], id: session._id, subject: session.subject });
    } catch (err) {
      Alert.alert('Could not open session', errorText(err, 'Check your connection and try again.'));
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!params.resumeSessionId) return;
    openSession(params.resumeSessionId);
    navigation.setParams({ resumeSessionId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.resumeSessionId]);

  const startPractice = async () => {
    if (!assignmentMode && (!examId || !subjectId)) { Alert.alert('Choose a subject', 'Pick an exam subject before starting practice.'); return; }
    if (!assignmentMode && !questionCount) { Alert.alert('How many questions?', `Pick a number from 1 to ${PRACTICE_MAX_QUESTIONS}.`); return; }
    setLoading(true);
    try {
      // An assignment sets its own questions. Otherwise the server enforces the free limit and trims the count.
      const body = assignmentMode
        ? { assignment_id: params.assignmentId }
        : {
            mode: 'practice',
            exam_id: examId,
            subject_id: subjectId,
            question_count: questionCount,
            ...(year ? { year: Number(year) } : {}),
            ...(weakTopics ? { weak_topics: true } : topicId ? { topic_id: topicId } : {}),
          };
      const payload = unwrap(await sessionAPI.start(body));
      const session = payload.session;
      if (session?.questions?.length) begin({ list: session.questions, id: session._id, subject: session.subject });
      else Alert.alert('No questions yet', 'Try another subject or topic.');
    } catch (err) {
      const message = errorText(err, 'Failed to load questions.');
      if (errorCode(err) === 'MOCK_IN_PROGRESS') {
        confirmAction({ title: 'Your mock is still running', message, confirmText: 'Go to my mock', onConfirm: () => navigation.navigate('CBT') });
      } else if (isQuotaError(err)) {
        showQuotaAlert(navigation, message);
        loadTodayLeft();
      } else {
        Alert.alert('Practice unavailable', message);
      }
    } finally { setLoading(false); }
  };

  const submitAnswer = async (option) => {
    const q = questions[currentQ];
    if (!q || feedbackById[q._id] || checking || !sessionId) return;
    setChecking(true);
    try {
      const payload = unwrap(await sessionAPI.answer(sessionId, { question_id: q._id, selected_option: option }));
      setAnswers((prev) => ({ ...prev, [q._id]: option }));
      setFeedbackById((prev) => ({ ...prev, [q._id]: feedbackFrom(payload) }));
      loadTodayLeft();
    } catch (err) {
      const code = errorCode(err);
      if (SESSION_FINISHED_CODES.includes(code)) { showResult(sessionId); return; }
      // A lost reply can make a retry hit the lock. The answer is saved, so read it back.
      if (code === 'ANSWER_LOCKED') {
        try {
          const session = unwrap(await sessionAPI.get(sessionId)).session;
          const saved = session?.questions?.find((item) => String(item._id) === String(q._id));
          if (saved?.selected_option) {
            setAnswers((prev) => ({ ...prev, [q._id]: saved.selected_option }));
            if (saved.correct_option) setFeedbackById((prev) => ({ ...prev, [q._id]: feedbackFrom(saved) }));
            return;
          }
        } catch (_) {
          // fall through to the message below
        }
      }
      if (isQuotaError(err)) showQuotaAlert(navigation, errorText(err));
      else Alert.alert('Could not check answer', errorText(err, 'Check your connection and try again.'));
    }
    finally { setChecking(false); }
  };

  const completeSession = async () => {
    if (!sessionId || finishing) return;
    setFinishing(true);
    try {
      const payload = unwrap(await sessionAPI.submit(sessionId));
      showResult(sessionId, payload.result);
    } catch (err) {
      if (SESSION_FINISHED_CODES.includes(errorCode(err))) { showResult(sessionId); return; }
      Alert.alert('Could not finish practice', errorText(err, 'Check your connection and try again.'));
    } finally { setFinishing(false); }
  };

  const answeredCount = Object.keys(answers).length;
  const confirmFinish = () => confirmAction({
    title: 'Finish this practice?',
    message: finishPracticeMessage(questions.length, answeredCount),
    confirmText: 'Finish',
    onConfirm: completeSession,
  });

  const subjectName = (id) => {
    if (!id) return null;
    const match = subjects.find((item) => String(idOf(item)) === String(id))
      || (user?.selected_subjects || []).find((item) => typeof item === 'object' && String(idOf(item)) === String(id));
    return match ? nameOf(match) : null;
  };
  const pickedSubjectName = params.subjectName || subjectName(subjectId) || 'Subject';
  const pickedTopicName = params.topicName || nameOf(topics.find((item) => String(item._id) === String(topicId)) || 'Topic');

  if (questions.length > 0) {
    const q = questions[currentQ];
    const feedback = feedbackById[q._id];
    const atLast = currentQ === questions.length - 1;
    const progress = ((currentQ + 1) / questions.length) * 100;
    const runnerSubject = subjectName(sessionSubjectId) || params.subjectName || null;
    const infoLine = [runnerSubject, q.topic ? nameOf(q.topic) : null, q.year ? String(q.year) : null].filter(Boolean).join(' · ');
    const correctLine = feedback?.correctAnswer ? `The correct answer is ${optionText(q.options, feedback.correctAnswer)}` : null;
    return (
      <View style={styles.container}>
        <View style={styles.qTop}>
          <View style={styles.qTopRow}>
            <TouchableOpacity onPress={() => confirmAction({ title: 'Leave practice?', message: 'Your answers so far are saved. You can carry on from Review.', confirmText: 'Leave', onConfirm: resetToSetup })} style={styles.backBtn} testID="leave-practice" accessibilityLabel="Leave practice">
              <Ionicons name="arrow-back" size={22} color={colors.primaryDark} />
            </TouchableOpacity>
            <Text style={styles.qCounter} testID="practice-counter">Question {currentQ + 1} of {questions.length}</Text>
            <TouchableOpacity onPress={confirmFinish} disabled={finishing} style={styles.finishBtn} testID="practice-finish">
              {finishing ? <ActivityIndicator size="small" color={colors.primaryDark} /> : <Text style={styles.finishBtnText}>Finish</Text>}
            </TouchableOpacity>
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
          <View style={styles.metaRow}>
            <Text style={styles.topic} numberOfLines={1}>{infoLine || 'Practice'}</Text>
            <Text style={styles.answeredText} testID="practice-answered">{answeredCount} answered</Text>
          </View>
        </View>

        <ScrollView style={styles.qArea} contentContainerStyle={styles.qAreaContent}>
          <View style={styles.questionCard}>
            <Text style={styles.qText}>{q.stem_text || q.question}</Text>
          </View>

          {optionRows(q.options).map((option) => {
            const selected = answers[q._id] === option.label;
            const isCorrect = feedback && option.label === feedback.correctAnswer;
            const isWrong = feedback && selected && !feedback.isCorrect;
            return (
              <TouchableOpacity
                key={option.label}
                activeOpacity={0.85}
                style={[styles.option, selected && styles.optionSelected, isCorrect && styles.optionCorrect, isWrong && styles.optionWrong]}
                onPress={() => submitAnswer(option.label)}
                disabled={Boolean(feedback) || Boolean(answers[q._id]) || checking}
                testID={`practice-option-${option.label}`}
              >
                <View style={[styles.optionBadge, selected && styles.optionBadgeSelected, isCorrect && styles.optionBadgeCorrect, isWrong && styles.optionBadgeWrong]}>
                  <Text style={[styles.optionKey, (selected || isCorrect || isWrong) && styles.optionKeyActive]}>{option.label}</Text>
                </View>
                <Text style={styles.optionVal}>{option.text}</Text>
                {isCorrect ? <Ionicons name="checkmark-circle" size={20} color={colors.success} style={{ marginLeft: 8 }} /> : null}
                {isWrong ? <Ionicons name="close-circle" size={20} color={colors.danger} style={{ marginLeft: 8 }} /> : null}
              </TouchableOpacity>
            );
          })}
          {checking ? <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} /> : null}

          {feedback ? (
            <View style={[styles.feedback, feedback.isCorrect ? styles.feedbackCorrect : styles.feedbackWrong]} testID="practice-feedback">
              <View style={styles.feedbackHead}>
                <Ionicons name={feedback.isCorrect ? 'checkmark-circle' : 'close-circle'} size={20} color={feedback.isCorrect ? colors.success : colors.danger} />
                <Text style={[styles.feedbackTitle, { color: feedback.isCorrect ? colors.successDeep : colors.danger }]}>{feedback.isCorrect ? 'Correct' : 'Incorrect'}</Text>
              </View>
              {correctLine ? <Text style={styles.correctLine}>{correctLine}</Text> : null}
              <Text style={styles.whyTitle}>Why?</Text>
              <Text style={styles.explanation}>{feedback.explanation || 'No explanation for this question yet.'}</Text>
            </View>
          ) : null}

          <SessionQuestionActions
            questionId={q._id}
            bookmarked={Boolean(bookmarked[String(q._id)])}
            onBookmarkChange={(id, value) => setBookmarked((prev) => ({ ...prev, [id]: value }))}
            testPrefix="practice"
          />
        </ScrollView>

        <View style={styles.navBar}>
          <TouchableOpacity activeOpacity={0.8} style={[styles.navBtn, styles.navBtnGhost, currentQ === 0 && styles.navBtnDisabled]} onPress={() => setCurrentQ(Math.max(0, currentQ - 1))} disabled={currentQ === 0} testID="practice-prev">
            <Text style={[styles.navBtnText, styles.navBtnTextGhost]}>Previous</Text>
          </TouchableOpacity>
          {atLast ? (
            <TouchableOpacity activeOpacity={0.8} style={[styles.navBtn, finishing && styles.navBtnDisabled]} onPress={confirmFinish} disabled={finishing} testID="practice-next">
              <Text style={styles.navBtnText}>Finish practice</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity activeOpacity={0.8} style={styles.navBtn} onPress={() => setCurrentQ(currentQ + 1)} testID="practice-next">
              <Text style={styles.navBtnText}>Next</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const todayLeft = todayUsage?.remaining ?? null;
  const todayLimit = todayUsage?.limit ?? null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.setupContent}>
      <Text style={styles.kicker}>PRACTICE</Text>
      <Text style={styles.setupTitle}>Practice Questions</Text>
      <Text style={styles.setupSub}>Choose a subject and start practicing at your own pace.</Text>

      {lockedSelection ? (
        <View style={styles.lockCard}>
          <Text style={styles.lockLabel}>{assignmentMode ? 'Class assignment' : 'Selected for you'}</Text>
          <Text style={styles.lockValue}>{assignmentMode ? `${pickedSubjectName} · ${params.questionCount || ''} questions` : `${pickedSubjectName}${pickedTopicName ? ` · ${pickedTopicName}` : ''}`}</Text>
        </View>
      ) : (
        <>
          <Text style={styles.label}>Exam</Text>
          <View style={styles.chipRow}>
            {exams.map((exam) => {
              const active = String(examId) === String(exam._id);
              return (
                <TouchableOpacity key={exam._id} style={[styles.chip, active && styles.chipActive]} onPress={() => { setExamId(exam._id); setSubjectId(null); setTopicId(null); }}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{exam.name || exam.code}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Subject</Text>
          <View style={styles.chipRow}>
            {subjects.map((subject) => {
              const active = String(subjectId) === String(subject._id);
              return (
                <TouchableOpacity key={subject._id} style={[styles.chip, active && styles.chipActive]} onPress={() => { setSubjectId(subject._id); setTopicId(null); }}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{subject.name || subject.code}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {topics.length > 0 ? (
            <>
              <Text style={styles.label}>Topic (optional)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                <TouchableOpacity style={[styles.chip, !topicId && !weakTopics && styles.chipActive]} onPress={() => { setTopicId(null); setWeakTopics(false); }}><Text style={[styles.chipText, !topicId && !weakTopics && styles.chipTextActive]}>All topics</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.chip, weakTopics && styles.chipActive]} onPress={() => { setTopicId(null); setWeakTopics(true); }}><Text style={[styles.chipText, weakTopics && styles.chipTextActive]}>My weak topics</Text></TouchableOpacity>
                {topics.map((topic) => {
                  const active = !weakTopics && String(topicId) === String(topic._id);
                  return <TouchableOpacity key={topic._id} style={[styles.chip, active && styles.chipActive]} onPress={() => { setTopicId(topic._id); setWeakTopics(false); }}><Text style={[styles.chipText, active && styles.chipTextActive]}>{topic.name}</Text></TouchableOpacity>;
                })}
              </ScrollView>
            </>
          ) : null}

          {years.length > 0 ? (
            <>
              <Text style={styles.label}>Year (optional)</Text>
              <View style={styles.chipRow}>
                <TouchableOpacity style={[styles.chip, !year && styles.chipActive]} onPress={() => setYear(null)}><Text style={[styles.chipText, !year && styles.chipTextActive]}>Any</Text></TouchableOpacity>
                {years.map((y) => (
                  <TouchableOpacity key={y} style={[styles.chip, String(year) === String(y) && styles.chipActive]} onPress={() => setYear(y)}><Text style={[styles.chipText, String(year) === String(y) && styles.chipTextActive]}>{y}</Text></TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}
        </>
      )}

      {!assignmentMode ? (
        <>
          <Text style={styles.label}>Questions</Text>
          <View style={styles.chipRow}>
            {COUNT_CHOICES.map((n) => (
              <TouchableOpacity key={n} style={[styles.chip, questionCount === n && styles.chipActive]} onPress={() => setCountText(String(n))} testID={`practice-count-${n}`}>
                <Text style={[styles.chipText, questionCount === n && styles.chipTextActive]}>{n}</Text>
              </TouchableOpacity>
            ))}
            <TextInput
              value={countText}
              onChangeText={(text) => setCountText(text.replace(/[^0-9]/g, '').slice(0, 2))}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="1 to 50"
              placeholderTextColor={colors.faint}
              style={[styles.countInput, !questionCount && styles.countInputError]}
              accessibilityLabel="Number of questions"
              testID="practice-count-input"
            />
          </View>
          {!questionCount ? <Text style={styles.countError}>Pick a number from 1 to {PRACTICE_MAX_QUESTIONS}.</Text> : null}
          {todayLeft != null && todayLimit != null ? (
            <>
              <Text style={styles.todayLeft} testID="practice-today-left">
                {todayLeft === 0
                  ? `You've used today's ${todayLimit} free questions in ${pickedSubjectName}. Try another subject, come back tomorrow, or go Premium.`
                  : `${todayLeft} of ${todayLimit} free questions left today in ${pickedSubjectName}.${questionCount && todayLeft < questionCount ? ` You'll get ${todayLeft}.` : ''}`}
              </Text>
              {todayLeft === 0 ? (
                <TouchableOpacity onPress={() => navigation.navigate('Premium')} style={styles.premiumLink} testID="practice-go-premium">
                  <Text style={styles.premiumLinkText}>Go Premium</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <FigmaButton title="Start Practice" onPress={startPractice} loading={loading} style={{ marginTop: 24 }} testID="practice-start" />
    </ScrollView>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    setupContent: { padding: 20, paddingBottom: 40 },
    kicker: { color: colors.brand, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8, marginTop: 8 },
    setupTitle: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 8 },
    setupSub: { fontSize: 14, lineHeight: 21, color: colors.muted, marginBottom: 20 },
    label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 16, marginBottom: 10 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
    chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
    chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
    chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
    countInput: { width: 84, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.line, color: colors.textBody, fontSize: 13, textAlign: 'center', backgroundColor: colors.surface },
    countInputError: { borderColor: colors.danger },
    countError: { color: colors.danger, fontSize: 12, marginTop: 6 },
    todayLeft: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
    premiumLink: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber },
    premiumLinkText: { color: colors.amberStrong, fontSize: 13, fontWeight: '700' },
    lockCard: { backgroundColor: colors.primarySoft, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.lineSoft },
    lockLabel: { color: colors.muted, fontSize: 12, marginBottom: 4 },
    lockValue: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
    qTop: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
    qTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
    backBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
    finishBtn: { minWidth: 64, height: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
    finishBtnText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
    qCounter: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
    progressTrack: { height: 8, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.brand },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 12 },
    topic: { flex: 1, color: colors.muted, fontSize: 12 },
    answeredText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    qArea: { flex: 1 },
    qAreaContent: { padding: 20, paddingBottom: 24 },
    questionCard: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.line, marginBottom: 18 },
    qText: { color: colors.primaryDark, fontSize: 18, lineHeight: 28, fontWeight: '600' },
    option: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, marginBottom: 10 },
    optionSelected: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
    optionCorrect: { borderColor: colors.success, backgroundColor: colors.successSoft },
    optionWrong: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
    optionBadge: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    optionBadgeSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
    optionBadgeCorrect: { backgroundColor: colors.success, borderColor: colors.success },
    optionBadgeWrong: { backgroundColor: colors.danger, borderColor: colors.danger },
    optionKey: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
    optionKeyActive: { color: colors.white },
    optionVal: { flex: 1, color: colors.textBody, fontSize: 14, lineHeight: 20 },
    feedback: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, marginTop: 8 },
    feedbackCorrect: { backgroundColor: colors.successSoft, borderColor: colors.success },
    feedbackWrong: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
    feedbackHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    feedbackTitle: { fontSize: 17, fontWeight: '700' },
    correctLine: { color: colors.primaryDark, fontSize: 14, fontWeight: '600', lineHeight: 20, marginTop: 2 },
    whyTitle: { color: colors.brand, fontSize: 13, fontWeight: '700', marginTop: 10 },
    explanation: { color: colors.textBody, fontSize: 14, lineHeight: 20, marginTop: 4 },
    navBar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
    navBtn: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy },
    navBtnGhost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
    navBtnDisabled: { opacity: 0.45 },
    navBtnText: { color: colors.white, fontSize: 15, fontWeight: '700' },
    navBtnTextGhost: { color: colors.primaryDark },
  });
