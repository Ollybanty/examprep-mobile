import React, { useCallback, useContext, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import { bookmarksAPI, errorText, unwrapList } from '../services/api';
import { examIdOf, idOf, nameOf } from '../services/ui';
import { formatDate, pagesOf } from '../services/studentStats';
import { Pager, Pills, QuestionCard } from '../components/studentUi';
import BackButton from '../components/BackButton';
import { Skeleton, Bone, PageSkeleton } from '../components/Skeleton';

const KEY = 'bookmarked_questions';
const PAGE_SIZE = 10;

// Kept for older callers. The server list is the real one.
export async function getBookmarks() {
  try { const raw = await AsyncStorage.getItem(KEY); return raw ? JSON.parse(raw) : []; } catch { return []; }
}
export async function toggleBookmark(item) {
  const list = await getBookmarks();
  const exists = list.find((q) => q.id === item.id);
  const next = exists ? list.filter((q) => q.id !== item.id) : [item, ...list];
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export default function BookmarksScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user } = useContext(AuthContext);
  const [items, setItems] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const requestId = useRef(0);

  const subjects = user?.selected_subjects || [];

  const load = useCallback(async () => {
    const mine = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: PAGE_SIZE };
      if (subjectId) params.subject_id = subjectId;
      const res = await bookmarksAPI.list(params);
      if (mine !== requestId.current) return;
      const info = pagesOf(res?.data?.pagination, PAGE_SIZE);
      const list = unwrapList(res, 'bookmarks').filter((row) => row?.question?._id);
      // Removing the last one on a page leaves it empty, so step back a page
      if (!list.length && page > 1) { setPage(page - 1); return; }
      setItems(list);
      setTotal(info.total);
      setPages(info.pages);
    } catch (err) {
      if (mine !== requestId.current) return;
      setItems([]);
      setError(errorText(err, 'Could not load your bookmarks.'));
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }, [page, subjectId]);

  // Reload on focus so a report or a new bookmark elsewhere shows up
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = (q) => {
    Alert.alert('Remove bookmark?', 'This question will leave your saved list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setBusyId(q._id);
          try {
            await bookmarksAPI.toggle(q._id);
            await load();
          } catch (err) {
            Alert.alert('Could not remove bookmark', errorText(err));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const practise = (q) => {
    navigation.navigate('Practice', {
      examId: idOf(q.exam) || examIdOf(user),
      subjectId: idOf(q.subject),
      topicId: idOf(q.topic),
      subjectName: nameOf(q.subject),
      topicName: nameOf(q.topic),
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>SAVED</Text>
      <Text style={styles.title}>Bookmarks</Text>
      <Text style={styles.subtext}>Questions you saved for later review.</Text>

      <Pills
        options={[{ value: '', label: 'All' }, ...subjects.map((s) => ({ value: idOf(s), label: nameOf(s) }))]}
        value={subjectId}
        onChange={(v) => { setPage(1); setSubjectId(String(v)); }}
        testIDPrefix="bookmarks-subject"
      />

      {loading ? <Skeleton testID="bookmarks-total-loading"><Bone width={130} height={14} style={{ marginVertical: 4 }} /></Skeleton> : <Text style={styles.total} testID="bookmarks-total">{`${total} saved question${total === 1 ? '' : 's'}`}</Text>}

      {error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text></View> : null}

      {loading ? <PageSkeleton heading={false} cards={3} style={{ marginTop: 12 }} /> : items.length === 0 && !error ? (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={40} color={colors.primaryMid} />
          <Text style={styles.emptyTitle}>No bookmarks yet</Text>
          <Text style={styles.emptyText}>{subjectId ? 'No saved questions in this subject.' : 'Bookmark a question in a practice or the question bank and it will show here.'}</Text>
        </View>
      ) : items.map((row) => {
        const q = row.question;
        return (
          <QuestionCard
            key={q._id}
            question={q}
            heading={[nameOf(q.subject), q.topic ? nameOf(q.topic) : null, q.year || null].filter(Boolean).join(' · ')}
            note={row.bookmarked_at ? `Saved ${formatDate(row.bookmarked_at)}` : ''}
            bookmarked
            bookmarkLabel="Remove bookmark"
            busy={busyId === q._id}
            onBookmark={() => remove(q)}
            onReport={() => navigation.navigate('ErrorReport', { questionId: q._id, questionText: q.stem_text })}
            onPractise={idOf(q.topic) && idOf(q.subject) ? () => practise(q) : null}
          />
        );
      })}

      <Pager page={page} pages={pages} onChange={setPage} disabled={loading} testIDPrefix="bookmarks-page" />
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 12 },
  total: { color: colors.primaryDark, fontSize: 15, fontWeight: '700', marginTop: 14, marginBottom: 10 },
  notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 12 },
  noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  empty: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: colors.line, marginTop: 10 },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20 },
});
