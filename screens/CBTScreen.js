import React, { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { useScreenTheme } from '../theme';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { AuthContext } from '../App';
import { catalogAPI, errorCode, errorText, sessionAPI, unwrap, unwrapList } from '../services/api';
import { confirmAction, examIdOf, idOf, nameOf, optionRows } from '../services/ui';
import { fetchUsage, isProUser, isQuotaError, subjectUsage } from '../services/usageLimits';
import { fetchHistory, findRunningMock } from '../services/history';
import { Ionicons } from '@expo/vector-icons';
import FigmaButton from '../components/FigmaButton';
import { SESSION_FINISHED_CODES, submitMockMessage } from '../services/sessionReview';
import { showQuotaAlert } from '../services/sessionActions';
import BackButton from '../components/BackButton';

// Answering after the server timer ran out, or after another device submitted
const FINISHED_CODES = SESSION_FINISHED_CODES;

const formatTime = (seconds) => {
  if (seconds == null) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function CBTScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user, setSessionActive } = useContext(AuthContext);
  const params = route.params || {};
  const assignmentMode = Boolean(params.assignmentId);
  const [mode, setMode] = useState(
    !assignmentMode && params.mode === 'study' ? 'study' : 'exam',
  );
  const isStudy = mode === 'study';

  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const initialExamId = params.examId || examIdOf(user);
  const [examIds, setExamIds] = useState(params.examIds || (initialExamId ? [initialExamId] : []));
  const [subjectIds, setSubjectIds] = useState(
    params.subjectIds || (params.subjectId ? [params.subjectId] : []),
  );
  const [years, setYears] = useState([]);
  const [year, setYear] = useState(null);
  const studyCount = 20;
  const [usage, setUsage] = useState(null);
  const [runningMock, setRunningMock] = useState(null);
  const [questions, setQuestions] = useState([]);

  // Tells App.js to hide the tab bar in Focus Mode, only while this screen is the one showing.
  // The tab stays loaded after a mock, so going to the result or Home must bring the tabs back.
  const isFocused = useIsFocused();
  useEffect(() => {
    setSessionActive?.(isFocused && questions.length > 0);
  }, [isFocused, questions.length, setSessionActive]);
  useEffect(() => () => setSessionActive?.(false), [setSessionActive]);
  const [sessionId, setSessionId] = useState(null);
  const [sessionIds, setSessionIds] = useState([]);
  const [questionSessionMap, setQuestionSessionMap] = useState({});
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flags, setFlags] = useState({});
  const [timeRemaining, setTimeRemaining] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [studySession, setStudySession] = useState(isStudy);
  const [feedbackByQuestion, setFeedbackByQuestion] = useState({});

  const deadlineRef = useRef(0);
  const submittedRef = useRef(false);
  const submitRef = useRef(async () => {});
  const returningFromResult = useRef(false);
  const freeMocks = !isStudy && !assignmentMode && !isProUser(user);

  const examKey = examIds.map(String).join(',');

  useEffect(() => {
    catalogAPI
      .exams()
      .then((res) => {
        const list = unwrapList(res, 'exams');
        setExams(list);
        setExamIds((current) => {
          if (current.length > 0) return current;
          return list[0]?._id ? [list[0]._id] : [];
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!examKey) {
      setSubjects([]);
      return undefined;
    }
    let active = true;
    Promise.all(
      examKey
        .split(',')
        .filter(Boolean)
        .map((id) =>
          catalogAPI
            .subjects(id)
            .then((res) => unwrapList(res, 'subjects'))
            .catch(() => []),
        ),
    ).then((lists) => {
      if (!active) return;
      const merged = [];
      const seen = new Set();
      lists.flat().forEach((subject) => {
        const key = String(idOf(subject));
        if (!key || seen.has(key)) return;
        seen.add(key);
        merged.push(subject);
      });
      setSubjects(merged);
      setSubjectIds((current) =>
        current.filter((id) => merged.some((s) => String(idOf(s)) === String(id))),
      );
    });
    return () => {
      active = false;
    };
  }, [examKey]);

  useEffect(() => {
    setYears([]);
    setYear(null);
    if (!examIds[0] || !subjectIds[0]) return undefined;
    let active = true;
    catalogAPI
      .years(examIds[0], subjectIds[0])
      .then((res) => {
        if (!active) return;
        const list = unwrapList(res, 'years');
        setYears([...new Set(list.map(String).filter(Boolean))]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examIds[0], subjectIds[0]]);


  const mockExam = exams.find((exam) => String(exam._id) === String(examIds[0]));

  // Free plan: subjects that already had today's mock
  const loadUsage = useCallback(() => {
    if (!freeMocks || !examIds[0]) { setUsage(null); return; }
    fetchUsage(examIds[0]).then(setUsage).catch(() => setUsage(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freeMocks, examIds[0]]);
  useEffect(() => { loadUsage(); }, [loadUsage]);

  const loadRunningMock = useCallback(() => {
    fetchHistory({ mode: 'cbt', limit: 5 })
      .then(({ sessions }) => setRunningMock(findRunningMock(sessions) || null))
      .catch(() => setRunningMock(null));
  }, []);

  const mockDone = (subjectId) => subjectUsage(usage, subjectId)?.mock?.remaining === 0;
  // Free plan with no mock left in any subject today. A running mock can still be resumed above.
  const noMocksLeft = freeMocks && usage?.mocks?.limit != null && usage.mocks.remaining === 0;

  const finishSession = async () => {
    const ids = sessionIds.length ? sessionIds : sessionId ? [sessionId] : [];
    if (submittedRef.current || !ids.length) return;
    submittedRef.current = true;
    setSubmitting(true);

    try {
      const results = await Promise.all(ids.map((id) => sessionAPI.submit(id).then(unwrap).catch((e) => ({ error: e }))));
      const ok = results.filter((r) => !r?.error);
      if (!ok.length) throw (results[0]?.error || new Error('Submit failed'));
      const agg = { raw_score: 0, total_questions: 0, correct: 0, wrong: 0, skipped: 0 };
      ok.forEach((p) => {
        const r = p.result || {};
        agg.raw_score += Number(r.raw_score ?? r.correct ?? 0);
        agg.total_questions += Number(r.total_questions ?? 0);
        agg.correct += Number(r.correct ?? r.raw_score ?? 0);
        agg.wrong += Number(r.wrong ?? 0);
        agg.skipped += Number(r.skipped ?? 0);
      });
      const percentage = agg.total_questions ? Math.round((agg.raw_score / agg.total_questions) * 100) : 0;
      setSubmitting(false);
      returningFromResult.current = true;
      navigation.navigate('Result', { sessionId: ids[0], sessionIds: ids, result: { ...agg, percentage } });
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      if (FINISHED_CODES.includes(errorCode(err))) { goToResult(); return; }
      Alert.alert('Could not submit', errorText(err, err?.message || 'Please try again.'));
    }
  };

  // The server already finished this mock (time ran out or another device submitted), so there
  // is nothing left to submit. Show the result straight away.
  const goToResult = () => {
    const ids = sessionIds.length ? sessionIds : sessionId ? [sessionId] : [];
    if (!ids.length) return;
    submittedRef.current = true;
    setSubmitting(false);
    returningFromResult.current = true;
    navigation.navigate('Result', { sessionId: ids[0], sessionIds: ids });
  };

  const confirmSubmit = () => {
    const answered = Object.values(answers).filter(Boolean).length;
    const flagged = Object.values(flags).filter(Boolean).length;
    confirmAction({
      title: 'Submit this mock?',
      message: submitMockMessage(questions.length, answered, flagged),
      confirmText: 'Submit',
      onConfirm: finishSession,
    });
  };

  // The timer always calls the latest finishSession, so auto-submit cannot use a stale closure.
  useEffect(() => {
    submitRef.current = finishSession;
  });

  useEffect(() => {
    if (!sessionId || timeRemaining == null) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setTimeRemaining(left);
      if (left === 0) {
        clearInterval(timer);
        submitRef.current();
      }
    }, 1000);
    return () => clearInterval(timer);
    // Only restart this timer for a different session, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const beginSession = ({ list, id, ids = [], qMap = {}, seconds, study = false }) => {
    const saved = list.filter((q) => q.selected_option);
    const firstOpen = list.findIndex((q) => !q.selected_option);
    setQuestions(list);
    setSessionId(id);
    setSessionIds(ids.length ? ids : id ? [id] : []);
    setQuestionSessionMap(qMap);
    setCurrentQ(firstOpen > 0 ? firstOpen : 0);
    setAnswers(Object.fromEntries(saved.map((q) => [q._id, q.selected_option])));
    setFlags(Object.fromEntries(list.filter((q) => q.is_flagged_for_review).map((q) => [q._id, true])));
    setFeedbackByQuestion(
      study
        ? Object.fromEntries(
            saved
              .filter((q) => q.correct_option)
              .map((q) => [q._id, { isCorrect: q.is_correct, correctAnswer: q.correct_option, explanation: q.explanation_text }]),
          )
        : {},
    );
    setStudySession(study);
    setTimeRemaining(study ? null : seconds);
    setSaveError('');
    setSubmitting(false);
    submittedRef.current = false;
    deadlineRef.current = study ? 0 : Date.now() + seconds * 1000;
  };

  const resetToSetup = useCallback(() => {
    setQuestions([]);
    setSessionId(null);
    setSessionIds([]);
    setQuestionSessionMap({});
    setCurrentQ(0);
    setAnswers({});
    setFlags({});
    setFeedbackByQuestion({});
    setStudySession(false);
    setTimeRemaining(null);
    setSaveError('');
    setSubmitting(false);
    setLoading(false);
    submittedRef.current = false;
    deadlineRef.current = 0;
  }, []);

  // Only coming back from the result resets the screen. Switching tabs mid mock keeps it.
  useFocusEffect(
    useCallback(() => {
      if (returningFromResult.current) {
        resetToSetup();
        returningFromResult.current = false;
      }
      loadRunningMock();
      loadUsage();
    }, [resetToSetup, loadRunningMock, loadUsage]),
  );

  const openSession = async (id) => {
    setLoading(true);
    try {
      const session = unwrap(await sessionAPI.get(id)).session;
      if (!session || session.status !== 'in_progress') {
        returningFromResult.current = true;
        navigation.navigate('Result', { sessionId: id });
        return;
      }
      beginSession({ list: session.questions || [], id: session._id, seconds: Number(session.seconds_remaining) || 0, study: session.mode !== 'cbt' });
    } catch (err) {
      Alert.alert('Could not open session', err?.response?.data?.error?.message || 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!params.resumeSessionId) return;
    openSession(params.resumeSessionId);
    navigation.setParams({ resumeSessionId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.resumeSessionId]);

  const toggleExam = (id) => {
    const key = String(id);
    const selected = examIds.some((examId) => String(examId) === key);
    if (assignmentMode || !isStudy) {
      setExamIds([id]);
    } else {
      setExamIds(selected ? examIds.filter((examId) => String(examId) !== key) : [...examIds, id]);
    }
    // Subjects belong to an exam: clear the selection whenever exams change.
    setSubjectIds([]);
    setYear(null);
  };

  const toggleSubject = (id) => {
    const key = String(id);
    const selected = subjectIds.some((subjectId) => String(subjectId) === key);
    if (assignmentMode || !isStudy) {
      setSubjectIds(selected ? [] : [id]);
    } else {
      setSubjectIds(
        selected ? subjectIds.filter((subjectId) => String(subjectId) !== key) : [...subjectIds, id],
      );
    }
    setYear(null);
  };

  // The server allows one running mock and returns it with a 200 instead of starting another
  const startMock = async () => {
    const examId = examIds[0];
    const subjectId = subjectIds[0];
    if (!assignmentMode && (!examId || !subjectId)) {
      Alert.alert('Choose a subject', 'Pick an exam and a subject before starting.');
      return;
    }
    if (freeMocks) {
      try {
        const row = subjectUsage(await fetchUsage(examId), subjectId);
        if (row?.mock?.remaining === 0) {
          showQuotaAlert(
            navigation,
            `You've already done today's mock in ${row.subject_name}. Free users get 1 mock a day in each subject. Pick another subject, come back tomorrow, or go Premium.`,
            'Daily mock limit reached',
          );
          return;
        }
      } catch (_) {
        // the server still refuses anything over the limit
      }
    }

    setLoading(true);
    try {
      const res = await sessionAPI.start(
        assignmentMode ? { assignment_id: params.assignmentId } : { mode: 'cbt', exam_id: examId, subject_id: subjectId },
      );
      const session = unwrap(res).session;
      if (res.status === 200 && !assignmentMode && String(session.subject) !== String(subjectId)) {
        const running = subjects.find((s) => String(s._id) === String(session.subject));
        Alert.alert('You already have a mock running', `Your ${nameOf(running || 'other')} mock is still running, so it has been opened. Finish it before starting another.`);
      }
      beginSession({ list: session.questions || [], id: session._id, seconds: Number(session.seconds_remaining) || 0 });
    } catch (err) {
      const message = errorText(err, 'Check your connection.');
      if (isQuotaError(err)) {
        showQuotaAlert(navigation, message);
        loadUsage();
      } else {
        Alert.alert('Mock unavailable', message);
      }
    } finally {
      setLoading(false);
    }
  };

  const startStudy = async () => {
    if (examIds.length === 0 || subjectIds.length === 0) {
      Alert.alert('Choose a subject', 'Pick at least one exam and subject before starting.');
      return;
    }
    const combos = [];
    for (const examId of examIds) {
      for (const subjectId of subjectIds) {
        combos.push({ examId, subjectId });
      }
    }
    const uniqueCombos = combos.filter(
      (c, i, arr) => arr.findIndex((x) => String(x.examId) === String(c.examId) && String(x.subjectId) === String(c.subjectId)) === i,
    );

    setLoading(true);
    try {
      const base = Math.max(1, Math.floor(studyCount / uniqueCombos.length));
      let remainder = Math.max(0, studyCount - base * uniqueCombos.length);

      const requests = uniqueCombos.map(async (combo) => {
        const count = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        const payload = unwrap(
          await sessionAPI.start({
            mode: 'practice',
            exam_id: combo.examId,
            subject_id: combo.subjectId,
            question_count: count,
            ...(year ? { year: Number(year) } : {}),
          }),
        );
        return payload.session;
      });

      const settled = await Promise.allSettled(requests);
      const sessions = settled
        .filter((r) => r.status === 'fulfilled' && r.value?.questions?.length)
        .map((r) => r.value);

      if (!sessions.length) {
        const firstErr = settled.find((r) => r.status === 'rejected')?.reason;
        // keep the server error so QUOTA_EXCEEDED is recognised below
        if (firstErr?.response) throw firstErr;
        throw new Error(firstErr?.message || 'No questions are available for this selection yet.');
      }

      const qMap = {};
      const merged = [];
      sessions.forEach((session) => {
        (session.questions || []).forEach((q) => {
          merged.push({ ...q, _sessionId: session._id });
          qMap[q._id] = session._id;
        });
      });

      // De-dupe by question id if backend returns overlaps
      const seenQ = new Set();
      const deduped = merged.filter((q) => {
        const k = String(q._id);
        if (seenQ.has(k)) return false;
        seenQ.add(k);
        return true;
      });

      beginSession({
        list: deduped,
        id: sessions[0]._id,
        ids: sessions.map((s) => s._id),
        qMap,
        seconds: null,
        study: true,
      });
    } catch (err) {
      const message = errorText(err, err?.message || 'Check your connection.');
      if (isQuotaError(err)) showQuotaAlert(navigation, message);
      else Alert.alert('Study session unavailable', message);
    } finally {
      setLoading(false);
    }
  };

  const startCBT = () => (isStudy ? startStudy() : startMock());

  const selectAnswer = async (question, option) => {
    if (submitting) return;
    if (studySession && feedbackByQuestion[question._id]) return;
    setAnswers((prev) => ({ ...prev, [question._id]: option }));
    setSaveError('');

    const sid = questionSessionMap[question._id] || question._sessionId || sessionId;
    try {
      const payload = unwrap(
        await sessionAPI.answer(sid, {
          question_id: question._id,
          selected_option: option,
        }),
      );
      if (studySession) {
        // Practice answers already carry the answer key. Exam answers do not.
        setFeedbackByQuestion((prev) => ({
          ...prev,
          [question._id]: {
            isCorrect: payload.is_correct,
            correctAnswer: payload.correct_option,
            explanation: payload.explanation_text,
          },
        }));
      }
    } catch (err) {
      // Time ran out on the server, which has already submitted it: show the result
      if (FINISHED_CODES.includes(errorCode(err))) {
        if (studySession) submitRef.current();
        else goToResult();
        return;
      }
      if (studySession && isQuotaError(err)) {
        setAnswers((prev) => { const next = { ...prev }; delete next[question._id]; return next; });
        showQuotaAlert(navigation, errorText(err));
        return;
      }
      // A lost response can make a retry hit the practice answer lock. The answer
      // is already saved, so read the revealed feedback back instead of failing.
      if (studySession && err?.response?.data?.error?.code === 'ANSWER_LOCKED') {
        try {
          const payload = unwrap(await sessionAPI.get(sid));
          const saved = payload.questions?.find(
            (item) => String(item._id) === String(question._id),
          );
          if (saved?.correct_option) {
            setFeedbackByQuestion((prev) => ({
              ...prev,
              [question._id]: {
                isCorrect: saved.is_correct ?? option === saved.correct_option,
                correctAnswer: saved.correct_option,
                explanation: saved.explanation_text || '',
              },
            }));
            setSaveError('');
            return;
          }
        } catch (_) {
          // Fall through to the honest retry message below.
        }
      }
      setSaveError(
        studySession
          ? 'Answer was not saved. Tap the option again.'
          : 'That answer was not saved. Tap the option again.',
      );
    }
  };

  const toggleFlag = async (question) => {
    if (submitting) return;
    const next = !flags[question._id];
    setFlags((prev) => ({ ...prev, [question._id]: next }));
    try {
      const sid = questionSessionMap[question._id] || question._sessionId || sessionId;
      await sessionAPI.answer(sid, {
        question_id: question._id,
        ...(answers[question._id] ? { selected_option: answers[question._id] } : {}),
        is_flagged_for_review: next,
      });
    } catch (err) {
      if (FINISHED_CODES.includes(errorCode(err))) { goToResult(); return; }
      setSaveError('Flag was not saved. Tap it again.');
    }
  };

  // Mock answers can change until time is up. null tells the server to clear it.
  const clearAnswer = async (question) => {
    if (submitting || !answers[question._id]) return;
    const previous = answers[question._id];
    setAnswers((prev) => { const next = { ...prev }; delete next[question._id]; return next; });
    setSaveError('');
    try {
      await sessionAPI.answer(questionSessionMap[question._id] || question._sessionId || sessionId, { question_id: question._id, selected_option: null });
    } catch (err) {
      if (FINISHED_CODES.includes(errorCode(err))) { goToResult(); return; }
      setAnswers((prev) => ({ ...prev, [question._id]: previous }));
      setSaveError('The answer was not cleared. Try again.');
    }
  };


  if (questions.length > 0) {
    const question = questions[currentQ];
    const currentFeedback = feedbackByQuestion[question._id];
    const atLast = currentQ === questions.length - 1;
    const answeredCount = Object.keys(answers).length;
    const progress = ((currentQ + 1) / questions.length) * 100;
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.modeTitle}>{studySession ? 'Study Mode' : 'CBT Mock'}</Text>
              <Text style={styles.qCounter}>Question {currentQ + 1} of {questions.length}</Text>
            </View>
            {studySession ? (
              <View style={styles.studyPill}><Text style={styles.studyPillText}>No timer</Text></View>
            ) : (
              <View style={styles.topRight}>
                <View style={[styles.timerBox, timeRemaining <= 300 && styles.timerBoxDanger]}>
                  <Ionicons name="time-outline" size={16} color={timeRemaining <= 300 ? colors.danger : colors.primaryDark} />
                  <Text style={[styles.timer, timeRemaining <= 300 && styles.timerDanger]}>{formatTime(timeRemaining)}</Text>
                </View>
                <TouchableOpacity activeOpacity={0.8} disabled={submitting} onPress={confirmSubmit} style={[styles.topSubmit, submitting && styles.buttonDisabled]} testID="mock-submit-any">
                  {submitting ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.topSubmitText}>Submit</Text>}
                </TouchableOpacity>
              </View>
            )}
          </View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>{answeredCount} answered</Text>
            <Text style={styles.metaText}>{questions.length - answeredCount} left</Text>
          </View>
        </View>
        {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.navigator} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {questions.map((item, index) => (
            <TouchableOpacity
              key={item._id}
              activeOpacity={0.8}
              style={[
                styles.gridBtn,
                answers[item._id] && styles.gridBtnAnswered,
                index === currentQ && styles.gridBtnActive,
                flags[item._id] && styles.gridBtnFlagged,
              ]}
              onPress={() => setCurrentQ(index)}
              testID={`mock-grid-${index + 1}`}
            >
              <Text style={[styles.gridBtnText, (index === currentQ || answers[item._id]) && styles.gridBtnTextActive]}>{index + 1}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {!studySession ? (
          <View style={styles.legend}>
            <View style={styles.legendItem}><View style={[styles.legendSwatch, styles.gridBtnAnswered]} /><Text style={styles.legendText}>Answered</Text></View>
            <View style={styles.legendItem}><View style={[styles.legendSwatch, styles.gridBtnFlagged, styles.legendFlagged]} /><Text style={styles.legendText}>Flagged</Text></View>
            <View style={styles.legendItem}><View style={[styles.legendSwatch, styles.gridBtnActive]} /><Text style={styles.legendText}>Current</Text></View>
            <View style={styles.legendItem}><View style={styles.legendSwatch} /><Text style={styles.legendText}>Not answered</Text></View>
          </View>
        ) : null}

        <ScrollView style={styles.qArea} contentContainerStyle={styles.qAreaContent}>
          <View style={styles.questionCard}>
            <Text style={styles.qText}>{question.stem_text || question.questionText}</Text>
          </View>
          {optionRows(question.options).map((option) => {
            const selected = answers[question._id] === option.label;
            const isCorrect = studySession && currentFeedback && option.label === currentFeedback.correctAnswer;
            const isWrong = studySession && currentFeedback && selected && !currentFeedback.isCorrect;
            return (
              <TouchableOpacity
                key={option.label}
                activeOpacity={0.85}
                disabled={submitting || Boolean(studySession && currentFeedback)}
                style={[styles.option, selected && styles.optionSelected, isCorrect && styles.optionCorrect, isWrong && styles.optionWrong, submitting && styles.buttonDisabled]}
                onPress={() => selectAnswer(question, option.label)}
              >
                <View style={[styles.optionBadge, selected && styles.optionBadgeSelected, isCorrect && styles.optionBadgeCorrect, isWrong && styles.optionBadgeWrong]}>
                  <Text style={[styles.optionKey, (selected || isCorrect || isWrong) && styles.optionKeyWhite]}>{option.label}</Text>
                </View>
                <Text style={styles.optionVal}>{option.text}</Text>
              </TouchableOpacity>
            );
          })}
          {!studySession && answers[question._id] ? (
            <TouchableOpacity activeOpacity={0.8} disabled={submitting} onPress={() => clearAnswer(question)} style={styles.clearBtn} testID="mock-clear">
              <Ionicons name="close-circle-outline" size={16} color={colors.muted} />
              <Text style={styles.clearBtnText}>Clear answer</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>

        {studySession && currentFeedback ? (
          <View style={[styles.feedback, currentFeedback.isCorrect ? styles.feedbackCorrect : styles.feedbackWrong]}>
            <Text style={styles.feedbackTitle}>{currentFeedback.isCorrect ? 'Correct!' : 'Not quite'}</Text>
            {currentFeedback.correctAnswer ? <Text style={styles.explanation}>Correct answer: {currentFeedback.correctAnswer}</Text> : null}
            <Text style={styles.explanation}>{currentFeedback.explanation || 'Explanation not available for this question'}</Text>
          </View>
        ) : null}

        <View style={styles.navBar}>
          <TouchableOpacity activeOpacity={0.8} style={[styles.navBtn, styles.navBtnGhost, currentQ === 0 && styles.navBtnDisabled]} onPress={() => setCurrentQ(Math.max(0, currentQ - 1))} disabled={currentQ === 0} testID="mock-prev">
            <Text style={[styles.navBtnText, styles.navBtnTextGhost]}>Prev</Text>
          </TouchableOpacity>

          {!studySession && (
            <TouchableOpacity activeOpacity={0.8} disabled={submitting} style={[styles.flagBtn, flags[question._id] && styles.flagBtnActive]} onPress={() => toggleFlag(question)} testID="mock-flag">
              <Ionicons name={flags[question._id] ? 'flag' : 'flag-outline'} size={16} color={flags[question._id] ? colors.amberStrong : colors.muted} />
              <Text style={[styles.flagBtnText, flags[question._id] && styles.flagBtnTextActive]}>{flags[question._id] ? 'Flagged' : 'Flag'}</Text>
            </TouchableOpacity>
          )}

          {studySession ? (
            <TouchableOpacity activeOpacity={0.8} disabled={submitting} style={[styles.navBtn, styles.submitBtn]} onPress={finishSession}>
              {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.navBtnText}>Finish</Text>}
            </TouchableOpacity>
          ) : atLast ? (
            <TouchableOpacity activeOpacity={0.8} style={[styles.navBtn, styles.submitBtn, submitting && styles.buttonDisabled]} onPress={confirmSubmit} disabled={submitting} testID="submit-mock">
              {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.navBtnText}>Submit</Text>}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity activeOpacity={0.8} style={[styles.navBtn, styles.submitBtn]} onPress={() => setCurrentQ(currentQ + 1)} testID="mock-next">
              <Text style={styles.navBtnText}>Next</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // Setup screen (Figma: CBT/Mock setup)
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.setupContent}>
      <BackButton />
      <Text style={styles.kicker}>MOCK & STUDY</Text>
      <Text style={styles.setupTitle}>CBT Mock</Text>
      <Text style={styles.setupSub}>Practice in exam conditions or study with instant feedback.</Text>

      {runningMock ? (
        <View style={styles.runningCard}>
          <Ionicons name="time-outline" size={20} color={colors.amberStrong} />
          <View style={{ flex: 1 }}>
            <Text style={styles.runningTitle}>Your {nameOf(runningMock.subject)} mock is still running</Text>
            <Text style={styles.runningText}>The timer kept going while you were away.</Text>
          </View>
          <TouchableOpacity style={styles.runningBtn} onPress={() => openSession(runningMock._id)} activeOpacity={0.85}>
            <Text style={styles.runningBtnText}>Resume</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.modeRow}>
        <TouchableOpacity style={[styles.modeCard, !isStudy && styles.modeCardActive]} onPress={() => { setMode('exam'); setExamIds(examIds.slice(0, 1)); setSubjectIds([]); }} activeOpacity={0.85}>
          <Ionicons name="stopwatch-outline" size={22} color={!isStudy ? colors.brand : colors.muted} />
          <Text style={[styles.modeTitleCard, !isStudy && styles.modeTitleCardActive]}>Exam mode</Text>
          <Text style={styles.modeDesc}>Timed, submit at the end</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.modeCard, isStudy && styles.modeCardActive]} onPress={() => setMode('study')} activeOpacity={0.85}>
          <Ionicons name="book-outline" size={22} color={isStudy ? colors.brand : colors.muted} />
          <Text style={[styles.modeTitleCard, isStudy && styles.modeTitleCardActive]}>Study mode</Text>
          <Text style={styles.modeDesc}>Instant feedback, no timer</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>Exam</Text>
      <View style={styles.chipRow}>
        {exams.map((exam) => {
          const active = examIds.some((id) => String(id) === String(exam._id));
          return (
            <TouchableOpacity key={exam._id} style={[styles.chip, active && styles.chipActive]} onPress={() => toggleExam(exam._id)}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{exam.name || exam.code}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Subject</Text>
      <View style={styles.chipRow}>
        {subjects.map((subject) => {
          const active = subjectIds.some((id) => String(id) === String(subject._id));
          const done = freeMocks && mockDone(subject._id);
          return (
            <TouchableOpacity key={subject._id} disabled={done} style={[styles.chip, active && styles.chipActive, done && styles.chipDone]} onPress={() => toggleSubject(subject._id)}>
              <Text style={[styles.chipText, active && styles.chipTextActive, done && styles.chipTextDone]}>{subject.name || subject.code}{done ? ' (done today)' : ''}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {!isStudy && mockExam ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoText}>{mockExam.cbt_question_count} questions · {mockExam.cbt_duration_minutes} minutes</Text>
          {usage?.mocks?.limit != null ? (
            <Text style={styles.infoText}>Mocks left today: {usage.mocks.remaining} of {usage.mocks.limit} subjects</Text>
          ) : null}
          {!isProUser(user) && !assignmentMode ? <Text style={styles.infoHint}>Free plan: 1 mock a day in each subject.</Text> : null}
        </View>
      ) : null}

      {isStudy && years.length > 0 ? (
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

      {noMocksLeft ? (
        <View style={styles.limitCard} testID="mock-limit">
          <Text style={styles.limitText}>You've used today's free mock in all your subjects. Come back tomorrow, or go Premium for unlimited mocks.</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Premium')} style={styles.premiumLink} testID="mock-go-premium">
            <Text style={styles.premiumLinkText}>Go Premium</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <FigmaButton title={isStudy ? 'Start Study' : 'Start Mock Exam'} onPress={startCBT} loading={loading} disabled={noMocksLeft} style={{ marginTop: 24, marginBottom: 32 }} testID="mock-start" />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  setupContent: { padding: 20, paddingBottom: 40 },
  kicker: { color: colors.brand, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8, marginTop: 8 },
  setupTitle: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 8 },
  setupSub: { fontSize: 14, lineHeight: 21, color: colors.muted, marginBottom: 20 },
  modeRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  modeCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 16 },
  modeCardActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  modeTitleCard: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  modeTitleCardActive: { color: colors.primaryDark },
  modeDesc: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  label: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 16, marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  chipDone: { backgroundColor: colors.surfaceAlt, opacity: 0.6 },
  chipTextDone: { color: colors.muted },
  infoCard: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.line, gap: 4 },
  infoText: { color: colors.primaryDark, fontSize: 14, fontWeight: '600' },
  infoHint: { color: colors.muted, fontSize: 12 },
  runningCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber, marginBottom: 16 },
  runningTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  runningText: { color: colors.textBody, fontSize: 12, marginTop: 2 },
  runningBtn: { backgroundColor: colors.navy, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  runningBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  input: { marginTop: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.textBody, fontSize: 14 },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 6 },

  topBar: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modeTitle: { color: colors.primaryDark, fontSize: 20, fontWeight: '700' },
  qCounter: { color: colors.muted, fontSize: 12, marginTop: 4 },
  timerBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.lineSoft },
  timerBoxDanger: { backgroundColor: colors.dangerSoft, borderColor: '#F2CACA' },
  timer: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
  timerDanger: { color: colors.danger },
  studyPill: { backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.lineSoft },
  studyPillText: { color: colors.brand, fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 8, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.brand },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  metaText: { color: colors.muted, fontSize: 12 },
  saveError: { color: colors.danger, fontSize: 12, paddingHorizontal: 20, paddingTop: 8 },
  navigator: { maxHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.line },
  gridBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  gridBtnActive: { backgroundColor: colors.navy, borderColor: colors.primaryDark },
  gridBtnAnswered: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  gridBtnFlagged: { borderColor: colors.amber, borderWidth: 2 },
  gridBtnText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  gridBtnTextAnswered: { color: colors.primaryDark },
  gridBtnTextCurrent: { color: colors.white },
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
  optionKeyWhite: { color: colors.white },
  optionVal: { flex: 1, color: colors.textBody, fontSize: 14, lineHeight: 20 },
  buttonDisabled: { opacity: 0.6 },
  feedback: { padding: 16, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  feedbackCorrect: { backgroundColor: colors.correctBg },
  feedbackWrong: { backgroundColor: colors.wrongBg },
  feedbackTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  explanation: { color: colors.textBody, fontSize: 14, lineHeight: 20, marginTop: 4 },
  navBar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  navBtn: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy },
  navBtnGhost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  navBtnDisabled: { opacity: 0.45 },
  navBtnText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  navBtnTextGhost: { color: colors.primaryDark },
  submitBtn: { backgroundColor: colors.navy },
  flagBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  flagBtnActive: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  flagBtnText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  flagBtnTextActive: { color: colors.amberStrong },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topSubmit: { minHeight: 36, paddingHorizontal: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy },
  topSubmitText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceAlt },
  legendFlagged: { borderWidth: 2 },
  legendText: { color: colors.muted, fontSize: 11 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 8, paddingHorizontal: 4, marginTop: 2 },
  clearBtnText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  limitCard: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber },
  limitText: { color: colors.textBody, fontSize: 13, lineHeight: 19 },
  premiumLink: { alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.amber },
  premiumLinkText: { color: colors.amberStrong, fontSize: 13, fontWeight: '700' },
});
