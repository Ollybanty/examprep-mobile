import React, { useCallback, useEffect, useState, useContext } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../App';
import { examNameOf, nameOf } from '../services/ui';
import { authAPI, unwrap } from '../services/api';
import { formatDate, mockUsageText, practiceUsageText, resetTimeText } from '../services/studentStats';
import {
  getReminderSettings,
  scheduleDailyReminder,
  cancelDailyReminder,
  registerForPushNotifications,
} from '../services/notifications';
import { useScreenTheme, useTheme } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { replayTour } from '../components/AppTour';
import { CardBones, Skeleton } from '../components/Skeleton';

export default function SettingsScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { mode: themeMode, resolvedMode, setMode: setThemeMode } = useTheme();
  const { user, confirmLogout } = useContext(AuthContext);
  const isStudent = user?.role === 'student';
  const isPro = user?.plan_tier === 'pro';
  const [reminder, setReminder] = useState({ enabled: false, hour: 18, minute: 0 });
    const [examDateInput, setExamDateInput] = useState('');
  const [studyPrefs, setStudyPrefs] = useState(null);
  const [usage, setUsage] = useState(null);

  // Fresh numbers each time the tab opens, since practice elsewhere changes them
  useFocusEffect(useCallback(() => {
    if (!isStudent) return undefined;
    let active = true;
    authAPI.usage().then((res) => { if (active) setUsage(unwrap(res)); }).catch(() => { if (active) setUsage((u) => u || false); });
    return () => { active = false; };
  }, [isStudent, user?.target_exam]));

    useEffect(() => {
      let active = true;
      AsyncStorage.getItem('exam_date_v1').then((v) => { if (active && v) setExamDateInput(v); }).catch(() => {});
      AsyncStorage.getItem('study_prefs_v1').then((v) => { if (active && v) { try { setStudyPrefs(JSON.parse(v)); } catch (_) {} } }).catch(() => {});
      return () => { active = false; };
    }, []);

    const saveExamDate = async () => {
      const value = examDateInput.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T00:00:00`).getTime())) {
        Alert.alert('Exam date', 'Enter the date as YYYY-MM-DD, e.g. 2027-04-18.');
        return;
      }
      await AsyncStorage.setItem('exam_date_v1', value).catch(() => {});
      Alert.alert('Exam date saved', `Countdown set for ${value}.`);
    };

  useEffect(() => {
    let active = true;
    (async () => {
      const settings = await getReminderSettings();
      if (active) setReminder(settings);
    })();
    return () => { active = false; };
  }, []);

  const toggleReminder = async (value) => {
    if (value) {
      const id = await scheduleDailyReminder(reminder.hour, reminder.minute);
      if (!id) {
        Alert.alert('Notifications not enabled', 'Allow notifications for ExamPrep NG in your phone settings, then try again.');
        return;
      }
    } else {
      await cancelDailyReminder();
    }
    setReminder((prev) => ({ ...prev, enabled: value }));
  };

  const updateTime = async (field, text) => {
    const value = Math.min(field === 'hour' ? 23 : 59, Math.max(0, Number(text) || 0));
    const next = { ...reminder, [field]: value };
    setReminder(next);
    if (next.enabled) await scheduleDailyReminder(next.hour, next.minute);
  };

  const Row = ({ label, sublabel, onPress, testID }) => (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.8} testID={testID}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {sublabel ? <Text style={styles.rowSub}>{sublabel}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.eyebrow}>SETTINGS</Text>
      <Text style={styles.title}>Settings</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.value}>{user?.full_name || user?.name || 'Student'}</Text>
        <Text style={styles.rowSub}>{user?.email}</Text>
        {user?.created_at ? <Text style={styles.rowSub} testID="settings-member-since">Member since {formatDate(user.created_at)}</Text> : null}
        {isStudent ? (
          <>
            <Text style={styles.rowSub}>{isPro ? 'Pro plan' : 'Free plan'}</Text>
            {studyPrefs?.goal ? <Text style={styles.rowSub}>Goal: {studyPrefs.goal}</Text> : null}
            {studyPrefs?.studyTime ? <Text style={styles.rowSub}>Study time: {studyPrefs.studyTime}</Text> : null}
          </>
        ) : (
          <Text style={styles.rowSub}>{user?.role === 'admin' ? 'Admin' : 'Teacher'} account</Text>
        )}
      </View>

      {isStudent ? (
        <View style={styles.card}>
          <View style={styles.cardHeadRow}>
            <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Exam and subjects</Text>
            <TouchableOpacity style={styles.changeBtn} onPress={() => navigation.navigate('Onboarding', { edit: true })} testID="settings-change-subjects">
              <Text style={styles.changeBtnText}>Change</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.rowLabel}>{examNameOf(user)}</Text>
          <Text style={styles.rowSub}>{(user?.selected_subjects || []).map(nameOf).join(', ') || 'Not set up yet'}</Text>
        </View>
      ) : null}

      {isStudent && usage === null ? (
        <Skeleton testID="settings-usage-skeleton"><CardBones lines={4} /></Skeleton>
      ) : null}
      {isStudent && usage ? (
        <View style={styles.card} testID="settings-usage">
          <Text style={styles.sectionTitle}>Used today</Text>
          {(usage.practice || []).map((row) => (
            <View key={row.subject_id} style={styles.usageRow}>
              <Text style={styles.usageName}>{row.subject_name || 'Subject'}</Text>
              <Text style={styles.usageValue}>{practiceUsageText(row)}</Text>
            </View>
          ))}
          {(usage.practice || []).length === 0 ? <Text style={styles.rowSub}>No subjects yet.</Text> : null}
          <View style={[styles.usageRow, styles.usageMocks]}>
            <Text style={styles.usageName}>Mock exams</Text>
            <Text style={styles.usageValue}>{mockUsageText(usage.mocks)}</Text>
          </View>
          <Text style={styles.focusHint}>
            {usage.plan_tier === 'pro' ? 'Pro plan: no daily limit.' : `Free plan limits reset at ${resetTimeText(usage.resets_at)}.`}
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Appearance</Text>
        <Text style={styles.rowSub}>Make the app feel right on your phone.</Text>
        <View style={styles.lengthRow}>
          {[
            { value: 'light', label: 'Light', icon: 'sunny-outline' },
            { value: 'dark', label: 'Dark', icon: 'moon-outline' },
            { value: 'system', label: 'Auto', icon: 'phone-portrait-outline' },
          ].map((option) => {
            const selected = themeMode === option.value;
            return (
              <TouchableOpacity key={option.value} style={[styles.appearanceChip, selected && styles.appearanceChipSelected]} activeOpacity={0.8} onPress={() => setThemeMode(option.value)}>
                <Ionicons name={option.icon} size={15} color={selected ? colors.brand : colors.muted} />
                <Text style={[styles.lengthText, selected && styles.lengthTextSelected]}>{option.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.focusHint}>{resolvedMode === 'dark' ? 'Dark theme is active.' : 'Light theme is active.'}</Text>
      </View>

      {isStudent ? (
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Study</Text>
        <Row label="Session history" sublabel="Review every answer you have attempted" onPress={() => navigation.navigate('Review')} />
        <Row label="Focus mode" sublabel="Hide the tab bar during practice and mocks" onPress={() => navigation.navigate('Focus')} />
        <Row label="Weak topics" sublabel="See topics that need more practice" onPress={() => navigation.navigate('WeakTopics')} />
        <Row label="Bookmarks" sublabel="Saved questions for later" onPress={() => navigation.navigate('Bookmarks')} />
        <Row label="Question bank" sublabel="Browse questions by subject, topic and year" onPress={() => navigation.navigate('QuestionBank')} />
        <Row label="Progress" sublabel="Track your learning progress" onPress={() => navigation.navigate('Progress')} />
        <Row label="Analytics" sublabel="Performance trends and scores" onPress={() => navigation.navigate('Analytics')} />
        <Row label="Syllabus" sublabel="Browse subjects and topics" onPress={() => navigation.navigate('Syllabus')} />
      </View>
      ) : null}

      <View style={styles.card}>
          <Text style={styles.sectionTitle}>Exam date</Text>
          <Text style={styles.rowSub}>Used for the countdown on your home screen.</Text>
          <View style={styles.timeRow}>
            <TextInput style={[styles.timeInput, { flex: 1 }]} value={examDateInput} onChangeText={setExamDateInput} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} autoCapitalize="none" />
            <TouchableOpacity style={styles.examDateBtn} onPress={saveExamDate}><Text style={styles.examDateBtnText}>Save</Text></TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
        <Text style={styles.sectionTitle}>Daily reminder</Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowLabel}>Practise every day</Text>
            <Text style={styles.rowSub}>A gentle nudge at your chosen time</Text>
          </View>
          <Switch value={reminder.enabled} onValueChange={toggleReminder} trackColor={{ false: colors.line, true: colors.primaryMid }} thumbColor={reminder.enabled ? colors.brand : colors.white} />
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.rowLabel}>Time</Text>
          <TextInput style={styles.timeInput} keyboardType="number-pad" maxLength={2} value={String(reminder.hour).padStart(2, '0')} onChangeText={(v) => updateTime('hour', v)} />
          <Text style={styles.colon}>:</Text>
          <TextInput style={styles.timeInput} keyboardType="number-pad" maxLength={2} value={String(reminder.minute).padStart(2, '0')} onChangeText={(v) => updateTime('minute', v)} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <Row label="Assignment alerts" sublabel="Local alerts work now; cloud push needs EAS" onPress={async () => {
          const token = await registerForPushNotifications();
          Alert.alert(token ? 'Push notifications ready' : 'Local alerts are on', token ? 'You will receive cloud alerts for new assignments.' : 'You will be alerted when you open a class with a new assignment. Cloud push needs an EAS project.');
        }} />
        {isStudent ? (
          <>
            <Row label="Join a class" sublabel="Use a code from your teacher" onPress={() => navigation.navigate('ClassJoin')} />
            {!isPro ? <Row label="Go Premium" sublabel="Unlock full access" onPress={() => navigation.navigate('Premium')} /> : null}
          </>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Help</Text>
        <Row label="Take the tour" sublabel="A quick look at how the app works" onPress={replayTour} testID="settings-tour" />
      </View>

      <TouchableOpacity style={styles.logout} onPress={confirmLogout} activeOpacity={0.85} testID="settings-logout">
        <Text style={styles.logoutText}>Log out</Text>
      </TouchableOpacity>
      <Text style={styles.version}>ExamPrep NG</Text>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  sectionTitle: { color: colors.primaryDark, fontWeight: '700', fontSize: 16, marginBottom: 10 },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  changeBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: colors.brand },
  changeBtnText: { color: colors.brand, fontWeight: '700', fontSize: 13 },
  usageRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 6 },
  usageMocks: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 4, paddingTop: 10 },
  usageName: { color: colors.textBody, fontSize: 14, flex: 1 },
  usageValue: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  value: { color: colors.primaryDark, fontSize: 18, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { color: colors.textBody, fontSize: 14, fontWeight: '600' },
  rowSub: { color: colors.muted, fontSize: 12, marginTop: 3, lineHeight: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  lengthRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  appearanceChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  appearanceChipSelected: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
  lengthText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  lengthTextSelected: { color: colors.brand },
  focusHint: { color: colors.muted, fontSize: 11, marginTop: 10 },
  timeInput: { backgroundColor: colors.surfaceAlt, color: colors.primaryDark, borderRadius: 8, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10, paddingVertical: 8, width: 52, textAlign: 'center', fontWeight: '700' },
  examDateBtn: { backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  examDateBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  colon: { color: colors.primaryDark, fontWeight: 'bold' },
  logout: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8, borderWidth: 1, borderColor: '#F2CACA' },
  logoutText: { color: colors.danger, fontWeight: '700', fontSize: 16 },
  version: { color: colors.faint, textAlign: 'center', marginTop: 16, marginBottom: 24, fontSize: 11 },
});
