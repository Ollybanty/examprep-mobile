import AsyncStorage from '@react-native-async-storage/async-storage';

const FOCUS_KEY = 'focus_mode_v1';

export const emptyFocusMode = () => ({
  enabled: false,
  allowed: [],
  sources: [],
  allowedApps: ['phone', 'whatsapp', 'telegram'],
  updatedAt: null,
});

export const normalizeFocusMode = (value) => {
  if (!value || typeof value !== 'object') return emptyFocusMode();
  const allowed = Array.isArray(value.allowed)
    ? value.allowed
        .filter((item) => item && typeof item.id === 'string' && item.id)
        .map((item) => ({
          id: item.id,
          name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Contact',
          phone: typeof item.phone === 'string' ? item.phone : '',
          source: typeof item.source === 'string' ? item.source : 'contacts',
        }))
    : [];
  const sources = Array.isArray(value.sources)
    ? value.sources.filter((source) => ['contacts', 'whatsapp', 'telegram'].includes(source))
    : [];
  const allowedApps = Array.isArray(value.allowedApps)
    ? value.allowedApps.filter((app) => ['phone', 'whatsapp', 'telegram'].includes(app))
    : ['phone', 'whatsapp', 'telegram'];
  return {
    enabled: Boolean(value.enabled),
    allowed,
    sources: sources.length > 0 ? sources : ['contacts'],
    allowedApps: allowedApps.length > 0 ? allowedApps : ['phone', 'whatsapp', 'telegram'],
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
  };
};

export async function getFocusMode() {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_KEY);
    return normalizeFocusMode(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return emptyFocusMode();
  }
}

export async function saveFocusMode(value) {
  const next = normalizeFocusMode(value);
  await AsyncStorage.setItem(FOCUS_KEY, JSON.stringify(next));
  return next;
}
