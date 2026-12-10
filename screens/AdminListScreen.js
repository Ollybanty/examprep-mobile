import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { adminAPI, catalogAPI, unwrap, unwrapList, errorText } from '../services/api';
import { idOf, nameOf } from '../services/ui';
import { plural } from '../services/teacher';
import { NEXT_STATUS, SOURCE_NAMES, STATUS_BUTTONS, STATUS_CONFIRM, STATUS_NAMES } from '../services/adminQuestion';
import AdminPills from '../components/AdminPills';
import AdminPager from '../components/AdminPager';
import AdminInviteCard from '../components/AdminInviteCard';
import AdminReportCard from '../components/AdminReportCard';
import BackButton from '../components/BackButton';
import { PageSkeleton } from '../components/Skeleton';

const planOf = (u) => String(u?.plan_tier || 'free').toLowerCase();
const isActive = (u) => u?.is_active !== false;
const teacherStatusOf = (u) => u?.teacher_status || '';

const ROLE_PILLS = [
  { value: '', label: 'All' },
  { value: 'student', label: 'Students' },
  { value: 'teacher', label: 'Teachers' },
  { value: 'admin', label: 'Admins' },
];
const TEACHER_PILLS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];
const QUESTION_PILLS = [{ value: '', label: 'All' }, ...['draft', 'reviewed', 'published', 'flagged'].map((s) => ({ value: s, label: STATUS_NAMES[s] }))];
const REPORT_PILLS = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
];
const CLOSED_PILLS = REPORT_PILLS.filter((p) => p.value !== 'open');

const isUsersType = (type) => type === 'students' || type === 'payments';
const isReportsType = (type) => type === 'reports' || type === 'activity';
const pageSizeFor = (type) => (isReportsType(type) ? 10 : 20);

// The starting filter for each list. A status passed in the route (from Needs attention) wins.
function initialStatus(type, fromRoute) {
  const allowed = {
    teachers: TEACHER_PILLS, questions: QUESTION_PILLS, reports: REPORT_PILLS, activity: CLOSED_PILLS,
  }[type];
  if (allowed && fromRoute && allowed.some((p) => p.value === fromRoute)) return fromRoute;
  if (type === 'teachers') return 'pending';
  if (type === 'reports') return 'open';
  if (type === 'activity') return 'resolved';
  return '';
}

export default function AdminListScreen({ route, navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user: me } = useContext(AuthContext);
  const { title, subtitle, type } = route.params || {};
  const routeStatus = route.params?.status;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [status, setStatus] = useState(() => initialStatus(type, routeStatus));
  const [role, setRole] = useState(type === 'students' ? 'student' : '');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const requestId = useRef(0);

  // Needs attention can open this screen again with a new status while it is already in the stack
  useEffect(() => {
    if (routeStatus) { setStatus(initialStatus(type, routeStatus)); setPage(1); }
  }, [routeStatus, type]);

  // Waits 400 ms after the last key so each letter does not fire a request
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchText.trim();
      setSearch((prev) => { if (prev !== next) setPage(1); return next; });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (type !== 'questions') return;
    catalogAPI.subjects().then((res) => setSubjects(unwrapList(res, 'subjects'))).catch(() => setSubjects([]));
  }, [type]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError('');
    const limit = pageSizeFor(type);
    try {
      let res;
      if (type === 'teachers') res = await adminAPI.teachers({ status, page, limit });
      else if (isReportsType(type)) res = await adminAPI.reports({ status, page, limit });
      else if (type === 'questions') {
        res = await adminAPI.questions({
          page, limit, ...(status ? { status } : {}), ...(subjectId ? { subject_id: subjectId } : {}), ...(search ? { search } : {}),
        });
      } else res = await adminAPI.users({ page, limit, ...(role ? { role } : {}), ...(search ? { search } : {}) });
      if (id !== requestId.current) return;
      const list = unwrapList(res, isReportsType(type) ? 'reports' : type === 'questions' ? 'questions' : 'users');
      const meta = res?.data?.pagination || {};
      // Closing the last item on a page leaves it empty, so step back one
      if (!list.length && page > 1) { setPage((p) => Math.max(1, p - 1)); return; }
      setItems(list);
      setPages(meta.pages || 1);
      setTotal(meta.total ?? list.length);
    } catch (e) {
      if (id === requestId.current) setError(errorText(e, 'Could not load data.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [type, status, page, role, search, subjectId]);

  // Runs on first open, on every filter or page change, and when coming back from the editor
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const changeFilter = (setter) => (value) => { setter(value); setPage(1); };

  const act = async (id, fn) => {
    setBusyId(id);
    try { const out = await fn(); await load(); return out; }
    catch (e) { Alert.alert('Could not save', errorText(e)); return null; }
    finally { setBusyId(null); }
  };

  const confirm = (titleMsg, body, okText, fn) => Alert.alert(titleMsg, body, [
    { text: 'Cancel', style: 'cancel' },
    { text: okText, onPress: fn },
  ]);

  const myId = me?._id || me?.id;
  const isMe = (u) => Boolean((myId && String(u._id) === String(myId)) || (me?.email && u.email === me.email));

  const togglePlan = (u) => {
    const next = planOf(u) === 'pro' ? 'free' : 'pro';
    const label = next === 'pro' ? 'Make Pro' : 'Make Free';
    confirm(`${label}?`, `Set ${u.full_name || 'this student'} to the ${next === 'pro' ? 'Pro' : 'Free'} plan?`, label, () =>
      act(u._id, () => adminAPI.updateUser(u._id, { plan_tier: next })));
  };

  const toggleActive = (u) => {
    const next = !isActive(u);
    confirm(next ? 'Turn on this account?' : 'Turn off this account?',
      next ? `${u.full_name || 'This user'} will be able to log in again.` : `${u.full_name || 'This user'} will be logged out everywhere straight away.`,
      next ? 'Turn on' : 'Turn off',
      () => act(u._id, () => adminAPI.updateUser(u._id, { is_active: next })));
  };

  const decideTeacher = (u, decision) => confirm(
    decision === 'approved' ? 'Approve teacher?' : 'Reject teacher?',
    `${decision === 'approved' ? 'Approve' : 'Reject'} ${u.full_name || 'this teacher'}? They will be emailed.`,
    decision === 'approved' ? 'Approve' : 'Reject',
    async () => {
      const res = await act(u._id, () => adminAPI.approveTeacher(u._id, decision));
      if (res && unwrap(res)?.email_sent === false) Alert.alert('Saved', `Teacher ${decision}, but we could not email them.`);
    });

  const closeReport = (r, action, note) => {
    const resolving = action === 'resolve';
    confirm(
      resolving ? 'Resolve this report?' : 'Reject this report?',
      resolving ? 'The student will get an email with your note.' : 'The student will get an email with your note saying the question is correct.',
      resolving ? 'Resolve' : 'Reject',
      async () => {
        const res = await act(r._id, () => adminAPI.resolveReport(r._id, action, note));
        if (!res) return;
        const data = unwrap(res);
        const lines = [resolving ? 'Report resolved.' : 'Report rejected.'];
        if (data?.email_sent === false) lines.push('We could not email the student, so let them know another way if it matters.');
        if (data?.question_status === 'published' && r.question?.status === 'flagged') lines.push('The question is published again and back with students.');
        Alert.alert('Report closed', lines.join(' '));
      });
  };

  const setQuestionStatus = (q, next) => confirm(
    STATUS_CONFIRM[next].title, STATUS_CONFIRM[next].text, STATUS_BUTTONS[next],
    () => act(q._id, () => adminAPI.questionStatus(q._id, next)));

  const openQuestion = (q) => navigation?.navigate('AdminQuestion', { question: q });

  const Btn = ({ label, onPress, disabled, danger, testID }) => (
    <TouchableOpacity testID={testID} disabled={disabled} onPress={onPress} style={[styles.btn, danger && styles.btnDanger]}>
      <Text style={[styles.btnText, danger && styles.btnDangerText]}>{label}</Text>
    </TouchableOpacity>
  );

  const totalText = () => {
    if (total == null) return '';
    if (type === 'questions') return plural(total, 'question');
    if (type === 'teachers') return plural(total, 'teacher');
    if (isReportsType(type)) return plural(total, 'report');
    return plural(total, 'account');
  };

  const renderUser = (u) => {
    const busy = busyId === u._id;
    const self = isMe(u);
    const teacherList = type === 'teachers';
    const tStatus = teacherStatusOf(u);
    return (
      <View key={u._id} style={styles.card}>
        <Text style={styles.cardTitle} numberOfLines={2}>{u.full_name || u.email || 'User'}{self ? '  (you)' : ''}</Text>
        <Text style={styles.cardMeta}>
          {[u.email, u.role, teacherList ? tStatus : '', `${planOf(u) === 'pro' ? 'Pro' : 'Free'} plan`, isActive(u) ? 'Active' : 'Turned off'].filter(Boolean).join('  ·  ')}
        </Text>
        <View style={styles.btnRow}>
          {teacherList && tStatus !== 'approved' ? <Btn testID={`teacher-approve-${u._id}`} label={busy ? '…' : 'Approve'} disabled={busy} onPress={() => decideTeacher(u, 'approved')} /> : null}
          {teacherList && tStatus !== 'rejected' ? <Btn testID={`teacher-reject-${u._id}`} label={busy ? '…' : 'Reject'} disabled={busy} danger onPress={() => decideTeacher(u, 'rejected')} /> : null}
          {u.role === 'student' ? <Btn testID={`user-plan-${u._id}`} label={busy ? '…' : planOf(u) === 'pro' ? 'Make Free' : 'Make Pro'} disabled={busy} onPress={() => togglePlan(u)} /> : null}
          {!self ? <Btn testID={`user-active-${u._id}`} label={busy ? '…' : isActive(u) ? 'Turn off' : 'Turn on'} disabled={busy} danger={isActive(u)} onPress={() => toggleActive(u)} /> : null}
        </View>
      </View>
    );
  };

  const renderQuestion = (q) => {
    const busy = busyId === q._id;
    const meta = [q.topic?.name || 'No topic', q.year ? `Year ${q.year}` : '', `Version ${q.version || 1}`].filter(Boolean).join('  ·  ');
    const meta2 = [q.subject?.name, q.exam?.code || q.exam?.name, STATUS_NAMES[q.status] || q.status, SOURCE_NAMES[q.source] || q.source].filter(Boolean).join('  ·  ');
    return (
      <View key={q._id} style={styles.card}>
        {/* Only the top of a question card opens the editor, so the status buttons below get their own taps */}
        <TouchableOpacity testID={`question-open-${q._id}`} activeOpacity={0.85} onPress={() => openQuestion(q)}>
          <Text style={styles.cardTitle} numberOfLines={2}>{q.stem_text || 'Question'}</Text>
          <Text style={styles.cardMeta}>{meta}</Text>
          <Text style={styles.cardMeta}>{meta2}</Text>
        </TouchableOpacity>
        <View style={styles.btnRow}>
          {(NEXT_STATUS[q.status] || []).map((next) => (
            <Btn key={next} testID={`question-status-${next}-${q._id}`} label={busy ? '…' : STATUS_BUTTONS[next]} disabled={busy} danger={next === 'draft'} onPress={() => setQuestionStatus(q, next)} />
          ))}
        </View>
        <Text style={styles.editHint}>Tap the question to edit</Text>
      </View>
    );
  };

  const emptyText = () => {
    if (type === 'questions') return 'No questions match these filters.';
    if (isReportsType(type)) return `No ${status} reports.`;
    if (type === 'teachers') return `No ${status} teachers.`;
    return search ? 'No accounts match this search.' : 'No accounts here yet.';
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
      <BackButton />
      <Text style={styles.eyebrow}>ADMIN</Text>
      <Text style={styles.title}>{title || 'Management'}</Text>
      <Text style={styles.subtext}>{subtitle || 'Manage records.'}</Text>

      {type === 'teachers' ? <AdminInviteCard /> : null}

      {type === 'teachers' ? <AdminPills testIDPrefix="teacher-status" options={TEACHER_PILLS} value={status} onChange={changeFilter(setStatus)} /> : null}
      {type === 'reports' ? <AdminPills testIDPrefix="report-status" options={REPORT_PILLS} value={status} onChange={changeFilter(setStatus)} /> : null}
      {type === 'activity' ? <AdminPills testIDPrefix="report-status" options={CLOSED_PILLS} value={status} onChange={changeFilter(setStatus)} /> : null}
      {type === 'questions' ? <AdminPills testIDPrefix="question-status" options={QUESTION_PILLS} value={status} onChange={changeFilter(setStatus)} /> : null}
      {isUsersType(type) ? <AdminPills testIDPrefix="user-role" options={ROLE_PILLS} value={role} onChange={changeFilter(setRole)} /> : null}

      {type === 'questions' && subjects.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
          {[null, ...subjects].map((s) => {
            const sid = s ? idOf(s) : '';
            const active = String(sid) === String(subjectId);
            return (
              <TouchableOpacity key={sid || 'all'} testID={`question-subject-${sid || 'all'}`} style={[styles.chip, active && styles.chipActive]} onPress={() => changeFilter(setSubjectId)(sid)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{s ? nameOf(s) : 'All subjects'}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {type === 'questions' || isUsersType(type) ? (
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput
            testID={type === 'questions' ? 'question-search' : 'user-search'}
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
            placeholder={type === 'questions' ? 'Search question text' : 'Search by name or email'}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            maxLength={100}
          />
        </View>
      ) : null}

      <View style={styles.topRow}>
        <View>
          <TouchableOpacity testID="admin-list-refresh" style={styles.refresh} onPress={load}><Text style={styles.refreshText}>Refresh</Text></TouchableOpacity>
          {totalText() ? <Text style={styles.total}>{totalText()}</Text> : null}
        </View>
        {type === 'questions' ? (
          <TouchableOpacity testID="question-new" style={styles.newBtn} onPress={() => navigation?.navigate('AdminQuestion', {})}><Text style={styles.newBtnText}>+ New question</Text></TouchableOpacity>
        ) : null}
      </View>

      {loading && !items.length ? <PageSkeleton heading={false} rows={5} style={{ marginTop: 12 }} /> : error ? (
        <View style={styles.empty}><Ionicons name="alert-circle-outline" size={28} color={colors.amber} /><Text style={styles.emptyText}>{error}</Text></View>
      ) : items.length === 0 ? (
        <View style={styles.empty}><Ionicons name="folder-open-outline" size={34} color={colors.primaryMid} /><Text style={styles.emptyTitle}>Nothing here</Text><Text style={styles.emptyText}>{emptyText()}</Text></View>
      ) : (
        <View style={loading ? styles.fading : null}>
          {items.map((item) => {
            if (type === 'questions') return renderQuestion(item);
            if (isReportsType(type)) {
              return <AdminReportCard key={item._id} report={item} busy={busyId === item._id} onClose={closeReport} onEditQuestion={openQuestion} />;
            }
            return renderUser(item);
          })}
        </View>
      )}

      <AdminPager page={page} pages={pages} onChange={setPage} disabled={loading} />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  refresh: { alignSelf: 'flex-start' },
  refreshText: { color: colors.brand, fontSize: 14, fontWeight: '700' },
  total: { color: colors.muted, fontSize: 12, marginTop: 4 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  newBtn: { backgroundColor: colors.brand, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  newBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  editHint: { color: colors.brand, fontSize: 11, fontWeight: '600', marginTop: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, marginBottom: 12, backgroundColor: colors.surface },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.primaryDark, fontSize: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.brand },
  chipText: { color: colors.textBody, fontSize: 12, fontWeight: '500' },
  chipTextActive: { color: colors.primaryDark, fontWeight: '700' },
  fading: { opacity: 0.5 },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line, gap: 8 },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700' },
  emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  cardTitle: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.primarySoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  btnDanger: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  btnText: { color: colors.primaryDark, fontSize: 12, fontWeight: '700' },
  btnDangerText: { color: colors.danger },
});
