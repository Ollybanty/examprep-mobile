import React, { useCallback, useContext, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthContext } from '../App';
import { useFocusEffect } from '@react-navigation/native';
import { analyticsAPI, unwrap } from '../services/api';
import { fetchHistory, findRunningMock, resumeSession } from '../services/history';
import { fetchUsage, isProUser } from '../services/usageLimits';
import { examNameOf, nameOf } from '../services/ui';
import { radius, spacing, type, useScreenTheme } from '../theme';
import BrandMark from '../components/BrandMark';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { computeStreak, sessionDateOf, daysUntil } from '../services/streaks';

export default function DashboardScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user, confirmLogout } = useContext(AuthContext);
  const [stats, setStats] = useState({ sessions: null, strong: null, weak: null });
  const [running, setRunning] = useState(null);
  const [usage, setUsage] = useState(null);
  const [streak, setStreak] = useState(null);
  const [examDate, setExamDate] = useState(null);
  const isPro = isProUser(user);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [history, mastery, today] = await Promise.all([
          fetchHistory().catch(() => null),
          analyticsAPI.mastery().catch(() => null),
          fetchUsage().catch(() => null),
        ]);
        if (!active) return;
        const masteryData = mastery ? unwrap(mastery) : null;
        const rows = (masteryData?.subjects || []).flatMap((group) => group.topics || []);
        setStats({
          sessions: history ? history.total : null,
          strong: masteryData ? rows.filter((row) => row.status === 'strong').length : null,
          weak: masteryData ? rows.filter((row) => row.status === 'weak').length : null,
        });
        setRunning(history ? findRunningMock(history.sessions) || null : null);
        setUsage(today);
        setStreak(computeStreak((history?.sessions || []).map(sessionDateOf)));
        AsyncStorage.getItem('exam_date_v1').then((v) => { if (active) setExamDate(v || null); }).catch(() => {});
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  const firstName = (user?.full_name || user?.name || 'Student').split(' ')[0];
  const subjects = (user?.selected_subjects || []).map(nameOf).slice(0, 3).join(' · ');
  const daysLeft = daysUntil(examDate);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Hello, {firstName}!</Text>
          <Text style={styles.meta}>{examNameOf(user)} · {isPro ? 'Pro plan' : 'Free plan'}</Text>
        </View>
        {user?.plan_tier !== 'pro' ? (
          <TouchableOpacity style={styles.premiumBtn} onPress={() => navigation.navigate('Premium')}>
            <Text style={styles.premiumBtnText}>Go Premium</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}><Text style={styles.heroBadgeText}>Ready to practice</Text></View>
          <BrandMark width={110} height={28} />
        </View>
        <Text style={styles.heroTitle}>Practice smarter for your exam</Text>
        <Text style={styles.heroSub}>Track progress, practice questions, and improve weak topics.</Text>
        <TouchableOpacity style={styles.heroBtn} activeOpacity={0.85} onPress={() => navigation.navigate('Practice')}>
          <Text style={styles.heroBtnText}>Start Practice</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>

      {running ? (
        <TouchableOpacity style={styles.runningCard} activeOpacity={0.85} onPress={() => resumeSession(navigation, running)}>
          <Ionicons name="time-outline" size={20} color={colors.amberStrong} />
          <View style={{ flex: 1 }}>
            <Text style={styles.runningTitle}>Your {nameOf(running.subject)} mock is still running</Text>
            <Text style={styles.runningText}>Tap to continue. The timer keeps going.</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.primaryDark} />
        </TouchableOpacity>
      ) : null}

      {usage ? (
        <View style={styles.usageCard}>
          <Text style={styles.usageTitle}>Today</Text>
          {isPro ? (
            <Text style={styles.usageLine}>Pro plan: no daily limits. {usage.mocks?.started || 0} mock(s) started today.</Text>
          ) : (
            <>
              <Text style={styles.usageLine}>Mocks left: {usage.mocks?.remaining} of {usage.mocks?.limit} subjects (1 a day in each)</Text>
              {(usage.practice || []).map((row) => (
                <Text key={row.subject_id} style={styles.usageLine}>
                  {row.subject_name}: {row.answered}/{row.limit} practice questions{row.mock?.remaining === 0 ? ' · mock done' : ''}
                </Text>
              ))}
              <Text style={styles.usageHint}>Free limits reset at midnight.</Text>
            </>
          )}
        </View>
      ) : null}

      {streak || examDate ? (
        <View style={styles.streakRow}>
          <TouchableOpacity style={styles.streakCard} activeOpacity={0.85} onPress={() => navigation.navigate('Progress')}>
            <Ionicons name="flame-outline" size={20} color={colors.amberStrong} />
            <Text style={styles.streakValue}>{streak?.current ?? 0} day{(streak?.current ?? 0) === 1 ? '' : 's'}</Text>
            <Text style={styles.streakLabel}>Study streak</Text>
            <Text style={styles.streakMeta}>Best {streak?.longest ?? 0} · {streak?.thisWeek ?? 0} active in last 7 days</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.streakCard} activeOpacity={0.85} onPress={() => navigation.navigate('Settings')}>
            <Ionicons name="calendar-outline" size={20} color={colors.brand} />
            {daysLeft == null ? (<>
              <Text style={styles.streakValue}>Set date</Text>
              <Text style={styles.streakLabel}>Exam countdown</Text>
              <Text style={styles.streakMeta}>Tap to add your exam date</Text>
            </>) : daysLeft < 0 ? (<>
              <Text style={styles.streakValue}>Done</Text>
              <Text style={styles.streakLabel}>Exam date passed</Text>
              <Text style={styles.streakMeta}>{examDate}</Text>
            </>) : (<>
              <Text style={styles.streakValue}>{daysLeft} day{daysLeft === 1 ? '' : 's'}</Text>
              <Text style={styles.streakLabel}>to your exam</Text>
              <Text style={styles.streakMeta}>{daysLeft === 0 ? 'Exam day is today!' : examDate}</Text>
            </>)}
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.stats}>
        <Stat label="Sessions" value={stats.sessions} icon="time-outline" color={colors.brand} bg={colors.primarySoft} />
        <Stat label="Strong" value={stats.strong} icon="checkmark-circle-outline" color={colors.successDeep} bg={colors.successSoft} />
        <Stat label="To fix" value={stats.weak} icon="alert-circle-outline" color={colors.amberStrong} bg={colors.amberSoft} />
      </View>

      <Text style={styles.sectionLabel}>Quick actions</Text>
      <View style={styles.grid}>
        <ActionCard title="Mock & Study" detail="Exam or instant feedback" icon="stopwatch-outline" onPress={() => navigation.navigate('CBT')} colors={colors} styles={styles} />
        <ActionCard title="Weak Topics" detail="Fix what costs marks" icon="analytics-outline" onPress={() => navigation.navigate('WeakTopics')} colors={colors} styles={styles} />
        <ActionCard title="Progress" detail="Track your mastery" icon="trending-up-outline" onPress={() => navigation.navigate('Progress')} colors={colors} styles={styles} />
        <ActionCard title="Syllabus" detail="Browse subjects/topics" icon="list-outline" onPress={() => navigation.navigate('Syllabus')} colors={colors} styles={styles} />
        <ActionCard title="Bookmarks" detail="Saved questions" icon="bookmark-outline" onPress={() => navigation.navigate('Bookmarks')} colors={colors} styles={styles} />
        <ActionCard title="Join a Class" detail="Use teacher code" icon="people-outline" onPress={() => navigation.navigate('ClassJoin')} colors={colors} styles={styles} />
      </View>

      <TouchableOpacity
        style={styles.logout}
        activeOpacity={0.8}
        onPress={confirmLogout}
      >
        <Ionicons name="log-out-outline" size={16} color={colors.muted} />
        <Text style={styles.logoutText}>Log out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function Stat({ label, value, icon, color, bg }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={[styles.statValue, { color: colors.primaryDark }]}>{value == null ? '—' : value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ActionCard({ title, detail, icon, onPress, colors, styles }) {
  return (
    <TouchableOpacity style={styles.actionCard} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={22} color={colors.brand} />
      </View>
      <Text style={styles.actionTitle}>{title}</Text>
      <Text style={styles.actionDetail}>{detail}</Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.white },
    content: { padding: 20, paddingBottom: 32 },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, marginTop: 8 },
    hello: { fontSize: 28, fontWeight: '700', color: colors.primaryDark },
    meta: { color: colors.muted, fontSize: 13, marginTop: 4 },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    streakRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    streakCard: { flex: 1, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14 },
    streakValue: { fontSize: 20, fontWeight: '700', color: colors.primaryDark, marginTop: 8 },
    streakLabel: { color: colors.primaryDark, fontSize: 12, fontWeight: '600', marginTop: 2 },
    streakMeta: { color: colors.muted, fontSize: 11, marginTop: 3, lineHeight: 15 },
    heroCard: {
      backgroundColor: colors.primaryDark,
      borderRadius: 20,
      padding: 20,
      marginBottom: 20,
      overflow: 'hidden',
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    heroBadge: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    heroBadgeText: { color: colors.primaryPale, fontSize: 11, fontWeight: '600' },
    heroTitle: { color: colors.white, fontSize: 24, fontWeight: '700', lineHeight: 32, marginBottom: 8 },
    heroSub: { color: '#D7E3FF', fontSize: 13, lineHeight: 20, marginBottom: 18 },
    heroBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.brand, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, gap: 8 },
    heroBtnText: { color: colors.white, fontSize: 15, fontWeight: '700' },
    stats: { flexDirection: 'row', gap: 10, marginBottom: 22 },
    stat: { flex: 1, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 14, alignItems: 'flex-start' },
    statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
    statValue: { fontSize: 24, fontWeight: '700' },
    statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
    sectionLabel: { color: colors.primaryDark, fontSize: 18, fontWeight: '700', marginBottom: 12 },
    runningCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber, marginBottom: 16 },
    runningTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
    runningText: { color: colors.textBody, fontSize: 12, marginTop: 2 },
    usageCard: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, marginBottom: 16, gap: 4 },
    usageTitle: { color: colors.primaryDark, fontSize: 16, fontWeight: '700', marginBottom: 4 },
    usageLine: { color: colors.textBody, fontSize: 13, lineHeight: 19 },
    usageHint: { color: colors.muted, fontSize: 12, marginTop: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    actionCard: { width: '48%', backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E8EEF8', minHeight: 132 },
    actionIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1, borderColor: colors.line },
    actionTitle: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginBottom: 4 },
    actionDetail: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    logout: { marginTop: 24, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 },
    logoutText: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  });
