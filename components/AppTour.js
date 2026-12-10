import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { authAPI } from '../services/api';

// A short tour for new users. Steps with a tab point at that tab in the bottom bar,
// the rest show in the middle of the screen.
export const TOUR_STEPS = {
  student: [
    { icon: 'sparkles-outline', title: 'Welcome to ExamPrep NG 👋', text: "Here's a quick look around so you know where everything is. It takes less than a minute." },
    { tab: 'Dashboard', title: 'Home', text: "Your scores, your streak and what's left of today's free limits, plus shortcuts to Bookmarks, Analytics, the Question Bank and more." },
    { tab: 'Practice', title: 'Practice', text: 'Pick a subject and answer questions at your own pace. You see if you got each one right straight away.' },
    { tab: 'CBT', title: 'Mock & Study', text: 'Timed CBT mock exams like the real one. When time runs out your answers are submitted for you. The free plan gets one mock a day in each subject.' },
    { tab: 'Review', title: 'Review', text: "Every practice and mock you've taken. Open one to see each answer and where you went wrong." },
    { tab: 'Settings', title: 'Settings', text: "Change your exam and subjects, turn on Focus Mode, join your teacher's class, and find Bookmarks, Weak topics and more." },
    { icon: 'checkmark-circle-outline', title: "You're all set 🎉", text: 'Start with a practice in any subject. You can play this tour again from Settings, under Take the tour.' },
  ],
  teacher: [
    { icon: 'sparkles-outline', title: 'Welcome to ExamPrep NG 👋', text: "Here's a quick look at how to set work for your students. It takes less than a minute." },
    { tab: 'TeacherHome', title: 'Home', text: 'Everything starts here. Tap Create Class, then share its join code with your students so they can join.' },
    { icon: 'create-outline', title: 'Set assignments', text: 'On Home, tap Create Assignment. Pick a class, a subject and the questions, choose practice or a timed test, and set a deadline.' },
    { icon: 'bar-chart-outline', title: 'See results', text: 'Tap a class, or Student Performance on Home, to see how each student did on every assignment.' },
    { tab: 'Settings', title: 'Settings', text: 'Your account, the app theme and logging out. You can play this tour again from here.' },
    { icon: 'checkmark-circle-outline', title: "You're all set 🎉", text: 'Create your first class to get started.' },
  ],
  admin: [
    { icon: 'sparkles-outline', title: 'Welcome, admin 👋', text: "Here's a quick look at the admin side of the app. It takes less than a minute." },
    { tab: 'AdminHome', title: 'Home', text: 'Shortcuts to every admin job: students, teachers, reports, questions and more.' },
    { icon: 'school-outline', title: 'Teachers', text: "Open Teachers on Home to approve or reject teachers who signed up. They can't create classes until you approve them. You can invite another admin from there too." },
    { icon: 'library-outline', title: 'Questions and reports', text: 'Exam Management is where you add, edit and publish questions. Reports lists the questions students flagged as wrong.' },
    { tab: 'Analytics', title: 'Analytics', text: 'Numbers for the whole app: users, practice and mocks, and how the question bank is doing.' },
    { tab: 'Settings', title: 'Settings', text: 'Your account, the app theme and logging out. You can play this tour again from here.' },
    { icon: 'checkmark-circle-outline', title: "You're all set 🎉", text: 'Head to Home to get started.' },
  ],
};

const DIM = 'rgba(3, 29, 87, 0.62)';

// The server remembers the tour in user.tour_seen.mobile, so it shows once per account.
// A copy on the phone stops it coming back if saving to the server fails.
export const tourKey = (user) => `tour_done_${user?._id || user?.id || user?.email || ''}`;
const seenOnServer = (user) => Boolean(user?.tour_seen?.mobile);

// Settings calls this to play the tour again
let replayListener = null;
export function replayTour() {
  if (replayListener) replayListener();
}

// tabNames: the tab routes in order. bar: the tab bar's layout inside the same parent as this overlay.
export default function AppTour({ user, setUser, tabNames, bar, enabled }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [steps, setSteps] = useState(null);
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState(null);
  const role = user?.role;

  const start = useCallback(() => {
    const list = TOUR_STEPS[role];
    if (!list) return;
    setSteps(list.filter((step) => !step.tab || tabNames.includes(step.tab)));
    setIndex(0);
  }, [role, tabNames.join(',')]);

  const saveSeen = useCallback(async () => {
    try {
      const res = await authAPI.updateSettings({ tour_seen: 'mobile' });
      const fresh = res?.data?.data?.user;
      if (fresh && setUser) setUser(fresh);
    } catch (_) {
      // the copy on the phone covers it, we try the server again next time
    }
  }, [setUser]);

  // first time on this account
  useEffect(() => {
    if (!enabled || !user || seenOnServer(user)) return undefined;
    let cancelled = false;
    AsyncStorage.getItem(tourKey(user)).then((done) => {
      if (cancelled) return;
      // taken on this phone but the server missed it, so send it again
      if (done) saveSeen();
      else start();
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, user?._id, seenOnServer(user), start, saveSeen]);

  useEffect(() => {
    replayListener = start;
    return () => { if (replayListener === start) replayListener = null; };
  }, [start]);

  const finish = () => {
    AsyncStorage.setItem(tourKey(user), 'yes').catch(() => {});
    if (!seenOnServer(user)) saveSeen();
    setSteps(null);
  };

  if (!steps || !enabled) return null;
  const step = steps[index];
  const last = index === steps.length - 1;

  // the highlight box around the tab
  let spot = null;
  if (step.tab && bar && size) {
    const width = bar.width / tabNames.length;
    const i = tabNames.indexOf(step.tab);
    spot = { left: bar.x + i * width + 3, top: bar.y + 3, width: width - 6, height: bar.height - 6 };
  }

  // elevation keeps it above the tab bar's shadow on Android
  return (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: 50, elevation: 50 }]}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onStartShouldSetResponder={() => true}
      testID="tour"
    >
      {spot ? (
        <>
          {/* four dark panels around the tab leave it lit */}
          <View style={[styles.dim, { left: 0, right: 0, top: 0, height: spot.top }]} />
          <View style={[styles.dim, { left: 0, right: 0, top: spot.top + spot.height, bottom: 0 }]} />
          <View style={[styles.dim, { left: 0, width: spot.left, top: spot.top, height: spot.height }]} />
          <View style={[styles.dim, { left: spot.left + spot.width, right: 0, top: spot.top, height: spot.height }]} />
          <View pointerEvents="none" style={[styles.ring, spot]} testID="tour-spot" />
        </>
      ) : (
        <View style={[styles.dim, StyleSheet.absoluteFill]} />
      )}

      <View
        style={spot ? [styles.cardWrap, { bottom: size.height - spot.top + 14 }] : [StyleSheet.absoluteFill, styles.center]}
        pointerEvents="box-none"
      >
        <View style={styles.card} testID="tour-card">
          <Text style={styles.count} testID="tour-count">{index + 1} of {steps.length}</Text>
          {step.icon ? (
            <View style={styles.iconCircle}>
              <Ionicons name={step.icon} size={22} color={colors.brand} />
            </View>
          ) : null}
          <Text style={styles.title} testID="tour-title">{step.title}</Text>
          <Text style={styles.text}>{step.text}</Text>
          <View style={styles.actions}>
            <TouchableOpacity onPress={finish} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} testID="tour-skip">
              <Text style={styles.skip} numberOfLines={1}>Skip tour</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            {index > 0 ? (
              <TouchableOpacity style={styles.backBtn} onPress={() => setIndex(index - 1)} testID="tour-back">
                <Text style={styles.backText}>Back</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.nextBtn} onPress={() => (last ? finish() : setIndex(index + 1))} testID="tour-next">
              <Text style={styles.nextText} numberOfLines={1}>{last ? 'Finish' : index === 0 ? 'Show me around' : 'Next'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: DIM },
  ring: { position: 'absolute', borderRadius: 14, borderWidth: 3, borderColor: '#FACC15' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  cardWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  count: { color: colors.brand, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  iconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: 6 },
  text: { color: colors.textBody, fontSize: 14, lineHeight: 21, marginBottom: 18 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skip: { color: colors.brand, fontSize: 13, fontWeight: '700' },
  backBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line },
  backText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  nextBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999, backgroundColor: colors.brand },
  nextText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
