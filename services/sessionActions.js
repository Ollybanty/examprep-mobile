import { Alert } from 'react-native';
import { bookmarksAPI } from './api';

// The bookmarks list gives students at most 50 a page, so keep asking until every page is in.
// Otherwise a student with more than 50 saved questions would see some of them as not saved.
const BOOKMARK_PAGE = 50;
const MAX_PAGES = 40;

export async function fetchBookmarkedIds() {
  const ids = new Set();
  let page = 1;
  let pages = 1;
  do {
    const res = await bookmarksAPI.list({ page, limit: BOOKMARK_PAGE });
    const body = res?.data || {};
    const rows = Array.isArray(body.data) ? body.data : [];
    rows.forEach((row) => {
      const id = row?.question?._id;
      if (id) ids.add(String(id));
    });
    pages = Number(body.pagination?.pages) || 1;
    page += 1;
  } while (page <= pages && page <= MAX_PAGES);
  return ids;
}

// Free plan limit reached: show the server's message with a way to upgrade
export function showQuotaAlert(navigation, message, title = 'Daily limit reached') {
  Alert.alert(title, message, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Go Premium', onPress: () => navigation.navigate('Premium') },
  ]);
}
