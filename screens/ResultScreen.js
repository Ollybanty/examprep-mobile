import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useScreenTheme } from '../theme';
import {
  Animated,
  Easing,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { errorText, sessionAPI, unwrap } from '../services/api';
import { idOf, nameOf, optionRows } from '../services/ui';
import { REVIEW_FILTERS, filterReview, optionText, outcomeOf, reviewCounts, timeTaken } from '../services/sessionReview';
import { fetchBookmarkedIds } from '../services/sessionActions';
import SessionQuestionActions from '../components/sessionQuestionActions';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

const CONFETTI_COLORS = ['#0866F5', '#2456D8', '#83B7FF', '#F59E0B', '#43A047', '#031D57'];

const OUTCOME_LABELS = { correct: 'Correct', wrong: 'Wrong', skipped: 'Skipped' };

function Confetti({ show }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        id: i,
        left: (i * 37) % 100,
        delay: (i % 8) * 120,
        size: 6 + (i % 4) * 3,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotate: i % 2 === 0 ? '180deg' : '-180deg',
      })),
    [],
  );
  const anims = useRef(pieces.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!show) return;
    anims.forEach((a) => a.setValue(0));
    Animated.stagger(
      40,
      anims.map((a) =>
        Animated.timing(a, {
          toValue: 1,
          duration: 2200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [show, anims]);

  if (!show) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const t = anims[i];
        const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-20, 260] });
        const opacity = t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
        const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', p.rotate] });
        return (
          <Animated.View
            key={p.id}
            style={{
              position: 'absolute',
              top: 0,
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 1.4,
              backgroundColor: p.color,
              borderRadius: 2,
              opacity,
              transform: [{ translateY }, { rotate }],
            }}
          />
        );
      })}
    </View>
  );
}

// Study mode can run several practice sessions at once, so their scores are added up
function combineResults(results) {
  const agg = { raw_score: 0, total_questions: 0, correct: 0, wrong: 0, skipped: 0, status: 'submitted', submitted_at: null, mode: results[0]?.mode };
  results.forEach((r) => {
    agg.raw_score += Number(r.raw_score ?? r.correct ?? 0);
    agg.total_questions += Number(r.total_questions ?? 0);
    agg.correct += Number(r.correct ?? r.raw_score ?? 0);
    agg.wrong += Number(r.wrong ?? 0);
    agg.skipped += Number(r.skipped ?? 0);
    if (r.status === 'auto_submitted') agg.status = 'auto_submitted';
    if (r.submitted_at && (!agg.submitted_at || new Date(r.submitted_at) > new Date(agg.submitted_at))) agg.submitted_at = r.submitted_at;
  });
  agg.percentage = agg.total_questions ? Math.round((agg.raw_score / agg.total_questions) * 100) : null;
  return agg;
}

export default function ResultScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { sessionId, sessionIds, result: passedResult, reviewQuestions } = route.params || {};
  const ids = Array.isArray(sessionIds) && sessionIds.length ? sessionIds : sessionId ? [sessionId] : [];
  const idKey = ids.join(',');
  const [result, setResult] = useState(passedResult || null);
  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState(reviewQuestions || passedResult?.items || []);
  const [reviewError, setReviewError] = useState('');
  const [loading, setLoading] = useState(ids.length > 0);
  const [bookmarked, setBookmarked] = useState({});
  const [filter, setFilter] = useState('all');
  const scrollRef = useRef(null);
  const reviewY = useRef(0);

  // Every page of bookmarks, so a student with more than 50 still sees the right state
  useEffect(() => {
    fetchBookmarkedIds()
      .then((set) => setBookmarked(Object.fromEntries([...set].map((id) => [id, true]))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ids.length) return undefined;
    let active = true;
    setLoading(true);
    (async () => {
      const [reviews, first] = await Promise.all([
        Promise.all(ids.map((id) => sessionAPI.review(id).then((res) => ({ payload: unwrap(res) })).catch((error) => ({ error })))),
        sessionAPI.get(ids[0]).then((res) => unwrap(res).session || null).catch(() => null),
      ]);
      if (!active) return;
      setSession(first);
      const ok = reviews.filter((r) => r.payload);
      if (ok.length) {
        const several = ok.length > 1;
        const merged = [];
        ok.forEach(({ payload }) => (payload.questions || []).forEach((q) => merged.push(several ? { ...q, number: merged.length + 1 } : q)));
        setResult(several ? combineResults(ok.map(({ payload }) => payload.result || {})) : ok[0].payload.result || passedResult || null);
        setQuestions(merged);
        setReviewError('');
      } else {
        // Keep any score passed in. The review can be refused, for example while a mock is running.
        setReviewError(errorText(reviews[0]?.error, 'Could not load the answers. Check your connection and try again.'));
        if (!passedResult && first && first.status !== 'in_progress') {
          setResult({
            mode: first.mode,
            status: first.status,
            submitted_at: first.submitted_at,
            raw_score: first.raw_score,
            total_questions: first.total_questions,
            percentage: first.percentage,
          });
        }
      }
      setLoading(false);
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idKey]);

  if (loading) {
    return (
      <View style={styles.container}>
        <PageSkeleton stats={2} cards={3} />
      </View>
    );
  }

  const mode = result?.mode || session?.mode || null;
  const isMock = mode === 'cbt';
  const correct = result?.raw_score ?? result?.correct ?? 0;
  const total = result?.total_questions ?? 0;
  const percentage = result?.percentage != null ? Math.round(Number(result.percentage)) : total ? Math.round((correct / total) * 100) : null;
  const strongPass = percentage != null && percentage >= 75;
  const passed = percentage != null && percentage >= 50;
  const celebration = strongPass
    ? { icon: 'trophy-outline', title: 'Outstanding!', text: 'You smashed it. The cup is yours!', color: '#f59e0b' }
    : passed
      ? { icon: 'ribbon-outline', title: 'Nice work!', text: 'You got over half. Keep the streak going!', color: colors.teal }
      : { icon: 'trending-up-outline', title: 'Keep pushing', text: 'Not there yet. Review the misses and go again.', color: colors.amber };
  const autoSubmitted = result?.status === 'auto_submitted';
  const took = timeTaken(session?.started_at, result?.submitted_at || session?.submitted_at);
  const subjectLabel = session?.subject ? nameOf(session.subject) : null;

  const counts = reviewCounts(questions);
  const shown = filterReview(questions, filter);

  const practiceAgain = () => {
    if (isMock || ids.length > 1) {
      navigation.navigate('Main', { screen: 'CBT' });
      return;
    }
    const subjectId = idOf(session?.subject);
    const examId = idOf(session?.exam);
    navigation.navigate('Main', { screen: 'Practice', params: subjectId ? { subjectId, ...(examId ? { examId } : {}) } : {} });
  };

  const scrollToReview = () => scrollRef.current?.scrollTo({ y: reviewY.current, animated: true });

  return (
    <ScrollView ref={scrollRef} style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      <BackButton />
      <View style={styles.scoreCard}>
        <Confetti show={passed} />
        <Ionicons name={celebration.icon} size={48} color={celebration.color} style={styles.celebrationIcon} />
        <Text style={[styles.celebrationTitle, { color: celebration.color }]}>{celebration.title}</Text>
        <Text style={styles.modeLine}>
          {isMock ? 'Mock completed' : 'Practice completed'}{subjectLabel ? ` · ${subjectLabel}` : ''}
        </Text>
        <Text style={styles.score}>
          {correct}/{total}
        </Text>
        <Text style={styles.percentage}>{percentage == null ? '—' : `${percentage}%`}</Text>
        <Text style={styles.celebrationText}>{celebration.text}</Text>
        {autoSubmitted ? (
          <View style={styles.autoNote} testID="result-auto-submitted">
            <Ionicons name="time-outline" size={16} color={colors.amberStrong} />
            <Text style={styles.autoNoteText}>Time ran out, so it was submitted for you</Text>
          </View>
        ) : null}
        <View style={styles.breakdown}>
          <Text style={[styles.breakdownText, styles.green]}>{result?.correct ?? correct} correct</Text>
          <Text style={[styles.breakdownText, styles.red]}>{result?.wrong ?? 0} wrong</Text>
          <Text style={[styles.breakdownText, styles.grey]}>
            {result?.skipped ?? 0} skipped
          </Text>
        </View>
        {took ? <Text style={styles.timeTaken} testID="result-time">Time taken: {took}</Text> : null}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={[styles.actionBtn, styles.actionPrimary]} onPress={scrollToReview} activeOpacity={0.85} testID="result-review">
          <Text style={styles.actionPrimaryText}>Review answers</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={practiceAgain} activeOpacity={0.85} testID="result-again">
          <Text style={styles.actionText}>{isMock ? 'Take another mock' : 'Practice again'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionBtn} onPress={() => navigation.navigate('Main', { screen: 'Dashboard' })} activeOpacity={0.85} testID="result-dashboard">
          <Text style={styles.actionText}>Back to dashboard</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.shareBtn}
        activeOpacity={0.85}
        onPress={() =>
          Share.share({
            message: `I scored ${correct}/${total}${percentage != null ? ` (${percentage}%)` : ''} on ExamPrep NG! ${passed ? 'Practice is paying off.' : 'Reviewing my mistakes and going again.'}`,
          }).catch(() => {})
        }
      >
        <Text style={styles.shareBtnText}>Share result</Text>
      </TouchableOpacity>

      <View onLayout={(e) => { reviewY.current = e.nativeEvent.layout.y; }}>
        <Text style={styles.sectionTitle}>Answer review</Text>
        {questions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {REVIEW_FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <TouchableOpacity key={f.key} onPress={() => setFilter(f.key)} style={[styles.filterChip, active && styles.filterChipActive]} activeOpacity={0.8} testID={`review-filter-${f.key}`}>
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label} ({counts[f.key]})</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {questions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>{reviewError || 'No answer details available for this session.'}</Text>
        </View>
      ) : shown.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No questions here.</Text>
        </View>
      ) : null}

      {shown.map((q, i) => {
        const id = String(q._id || i);
        const outcome = outcomeOf(q);
        const number = q.number || i + 1;
        const selected = q.selected_option || null;
        const correctOption = q.correct_option || null;
        const topic = q.topic ? nameOf(q.topic) : '';
        return (
          <View key={`${id}-${number}`} style={[styles.reviewCard, outcome === 'correct' ? styles.correctCard : outcome === 'wrong' ? styles.wrongCard : styles.skippedCard]} testID={`review-${number}`}>
            <View style={styles.cardHead}>
              <Text style={styles.qNumber}>Question {number}</Text>
              <View style={[styles.badge, outcome === 'correct' ? styles.badgeGreen : outcome === 'wrong' ? styles.badgeRed : styles.badgeGrey]}>
                <Text style={[styles.badgeText, outcome === 'correct' ? styles.green : outcome === 'wrong' ? styles.red : styles.grey]}>{OUTCOME_LABELS[outcome]}</Text>
              </View>
              {q.is_flagged_for_review ? (
                <View style={[styles.badge, styles.badgeAmber]}><Text style={[styles.badgeText, { color: colors.amberStrong }]}>Flagged</Text></View>
              ) : null}
            </View>
            {topic ? <Text style={styles.topic}>{topic}{q.year ? ` · ${q.year}` : ''}</Text> : null}
            <Text style={styles.qText}>{q.stem_text || q.question || ''}</Text>
            {optionRows(q.options).map((option) => {
              const isCorrect = correctOption && option.label === correctOption;
              const isWrong = option.label === selected && correctOption && option.label !== correctOption;
              return (
                <Text key={option.label} style={[styles.option, isCorrect && styles.correctOption, isWrong && styles.wrongOption]}>
                  {option.label}. {option.text}
                </Text>
              );
            })}
            <Text style={styles.answerLine}>
              {selected ? `Your answer: ${optionText(q.options, selected)}` : 'You skipped this one.'}
            </Text>
            {correctOption ? <Text style={[styles.answerLine, styles.correctAnswerLine]}>Correct answer: {optionText(q.options, correctOption)}</Text> : null}
            <View style={styles.whyBox}>
              <Text style={styles.whyTitle}>Why?</Text>
              <Text style={styles.explanation}>
                {!correctOption
                  ? 'Skipped practice questions keep their answer hidden. Answer it in a practice to see it.'
                  : q.explanation_text || 'No explanation for this question yet.'}
              </Text>
            </View>
            <SessionQuestionActions
              questionId={q._id}
              bookmarked={Boolean(bookmarked[String(q._id)])}
              onBookmarkChange={(qid, value) => setBookmarked((prev) => ({ ...prev, [qid]: value }))}
              testPrefix={`review-${number}`}
            />
          </View>
        );
      })}

      {questions.length > 0 ? (
        <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('Main', { screen: 'Dashboard' })}>
          <Text style={styles.buttonText}>Back to dashboard</Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  centred: { justifyContent: 'center', alignItems: 'center' },
  subtext: { color: colors.muted, marginTop: 12 },
  scoreCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.lineSoft,
    marginBottom: 16,
    overflow: 'hidden',
  },
  celebrationIcon: { marginBottom: 4 },
  celebrationTitle: { fontSize: 24, fontWeight: '800', marginBottom: 4 },
  modeLine: { color: colors.muted, fontSize: 13, fontWeight: '600', marginBottom: 6, textAlign: 'center' },
  celebrationText: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 2 },
  score: { fontSize: 48, fontWeight: '700', color: colors.primaryDark },
  percentage: { fontSize: 22, color: colors.brand, marginTop: 2, fontWeight: '700' },
  autoNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber },
  autoNoteText: { color: colors.amberStrong, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  breakdown: { flexDirection: 'row', gap: 16, marginTop: 16 },
  breakdownText: { fontSize: 13, fontWeight: '700' },
  timeTaken: { color: colors.muted, fontSize: 13, marginTop: 10 },
  green: { color: colors.success },
  red: { color: colors.danger },
  grey: { color: colors.muted },
  actions: { gap: 10, marginBottom: 12 },
  actionBtn: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  actionPrimary: { backgroundColor: colors.navy, borderColor: colors.primaryDark },
  actionText: { color: colors.primaryDark, fontSize: 15, fontWeight: '700' },
  actionPrimaryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  sectionTitle: { fontSize: 20, fontWeight: '700', color: colors.primaryDark, marginBottom: 12 },
  shareBtn: { backgroundColor: colors.brand, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginBottom: 18 },
  shareBtnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  filterRow: { gap: 8, paddingBottom: 12 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  filterChipActive: { backgroundColor: colors.navy, borderColor: colors.primaryDark },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: colors.white },
  emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  emptyText: { color: colors.muted, textAlign: 'center' },
  reviewCard: { borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, backgroundColor: colors.surface },
  correctCard: { borderColor: colors.correctLine, backgroundColor: colors.correctBg },
  wrongCard: { borderColor: colors.wrongLine, backgroundColor: colors.wrongBg },
  skippedCard: { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
  cardHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  qNumber: { color: colors.brand, fontWeight: '700' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  badgeGreen: { backgroundColor: colors.successSoft, borderColor: colors.success },
  badgeRed: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  badgeGrey: { backgroundColor: colors.surfaceSoft, borderColor: colors.line },
  badgeAmber: { backgroundColor: colors.amberSoft, borderColor: colors.amber },
  badgeText: { fontSize: 11, fontWeight: '700' },
  topic: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  qText: { color: colors.primaryDark, fontSize: 15, lineHeight: 22, marginBottom: 8, fontWeight: '500' },
  option: { color: colors.textBody, fontSize: 13, paddingVertical: 2 },
  correctOption: { color: colors.successDeep, fontWeight: '700' },
  wrongOption: { color: colors.danger, fontWeight: '700' },
  answerLine: { color: colors.textBody, fontSize: 13, fontWeight: '600', marginTop: 8 },
  correctAnswerLine: { color: colors.successDeep, marginTop: 4 },
  whyBox: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  whyTitle: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  explanation: { color: colors.textBody, fontSize: 13, marginTop: 4, lineHeight: 19 },
  button: { backgroundColor: colors.navy, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8, marginBottom: 24 },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
