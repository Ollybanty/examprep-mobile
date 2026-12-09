import { Alert, Platform } from 'react-native';

// Small normalisers so screens can read backend snake_case and older response shapes.
export const optionRows = (options) => {
  if (!options) return [];
  if (Array.isArray(options)) {
    return options.map((o) =>
      typeof o === 'string' ? { label: '?', text: o } : { label: o.label, text: o.text },
    );
  }
  return Object.entries(options).map(([label, text]) => ({ label, text }));
};

export const idOf = (value) => (typeof value === 'string' ? value : value?._id);
export const nameOf = (value) =>
  typeof value === 'string' ? value : value?.name || value?.code || 'Subject';

export const examIdOf = (user) => idOf(user?.target_exam);
export const examNameOf = (user) => nameOf(user?.target_exam || 'Exam');

export const selectedSubjectIds = (user) =>
  (user?.selected_subjects || []).map(idOf).filter(Boolean);

export const statusLabel = (status) => {
  const labels = {
    weak: 'Weak',
    developing: 'Developing',
    strong: 'Strong',
    unrated: 'Not tried yet',
  };
  return labels[status] || status || '—';
};

export const statusColor = (status, palette) => {
  const tokens = {
    weak: palette?.danger || '#DC4545',
    developing: palette?.amber || '#F59E0B',
    strong: palette?.success || '#43A047',
    unrated: palette?.muted || '#70798A',
  };
  return tokens[status] || tokens.unrated;
};

// Alert.alert does nothing on web, so fall back to confirm() there
export const confirmAction = ({ title, message, confirmText = 'OK', destructive = false, onConfirm }) => {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
};
