import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { radius, type, useScreenTheme } from '../theme';
import {
  ActivityIndicator,
  Alert,
  NativeModules,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Contacts from 'expo-contacts';
import { emptyFocusMode, getFocusMode, saveFocusMode } from '../services/focusMode';
import { AuthContext } from '../App';
import { authAPI } from '../services/api';
import StudentPomodoro from '../components/studentPomodoro';
import BackButton from '../components/BackButton';
import { Ionicons } from '@expo/vector-icons';
import { PageSkeleton } from '../components/Skeleton';

const APPS = [
  { key: 'phone', label: 'Phone calls' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'telegram', label: 'Telegram' },
];

const SOURCES = [
  { key: 'contacts', label: 'Phone contacts' },
  { key: 'whatsapp', label: 'WhatsApp message contacts' },
  { key: 'telegram', label: 'Telegram message contacts' },
];

const normalizePhone = (value) => String(value || '').replace(/\D/g, '');

const contactRows = (contacts, source) =>
  contacts
    .map((contact) => {
      const phoneNumbers = Array.isArray(contact.phoneNumbers) ? contact.phoneNumbers : [];
      const primary = phoneNumbers.find((entry) => entry.isPrimary) || phoneNumbers[0];
      const phone = primary?.number || primary?.digits || '';
      const digits = normalizePhone(phone);
      const name = String(contact.name || '').trim();
      if (!digits && !name) return null;
      return {
        id: `${source}:${digits || name}`,
        name: name || phone || 'Contact',
        phone,
        source,
      };
    })
    .filter(Boolean);

export default function FocusScreen() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { user, refreshUser } = useContext(AuthContext);
  const [saveError, setSaveError] = useState('');
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [sources, setSources] = useState(['contacts']);
  const [allowed, setAllowed] = useState([]);
  const [allowedApps, setAllowedApps] = useState(['phone', 'whatsapp', 'telegram']);
  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [query, setQuery] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');

  const load = useCallback(async () => {
    const saved = await getFocusMode();
    setEnabled(saved.enabled);
    setSources(saved.sources);
    setAllowed(saved.allowed);
    setAllowedApps(Array.isArray(saved.allowedApps) && saved.allowedApps.length ? saved.allowedApps : ['phone', 'whatsapp', 'telegram']);
    setReady(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (user?.focus_mode_enabled) setEnabled(true);
  }, [user?.focus_mode_enabled]);

  const loadContacts = useCallback(async () => {
    setLoadingContacts(true);
    try {
      const permission = await Contacts.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Contacts access is off',
          'Allow Contacts access in your phone settings to pick people from your contact list.',
        );
        return;
      }
      if (typeof Contacts.getContactsAsync !== 'function') {
        Alert.alert(
          'Contact list unavailable',
          'Use “Add by hand” below for now, or open this screen in the Expo Go app.',
        );
        return;
      }
      const result = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
      });
      setContacts(Array.isArray(result.data) ? result.data : []);
    } catch (_) {
      Alert.alert('Could not load contacts', 'Try again, or add a person by hand.');
    } finally {
      setLoadingContacts(false);
    }
  }, []);

  useEffect(() => {
    if (enabled && sources.includes('contacts') && contacts.length === 0 && !loadingContacts) {
      loadContacts();
    }
  }, [enabled, sources, contacts.length, loadingContacts, loadContacts]);

  const candidates = useMemo(() => {
    const rows = [];
    const seen = new Set();
    const push = (person, source) => {
      const row = Array.isArray(person)
        ? contactRows(person, source)[0]
        : { ...person, source };
      if (!row || seen.has(row.id)) return;
      seen.add(row.id);
      rows.push(row);
    };
    if (sources.includes('contacts')) contacts.forEach((contact) => push(contact, 'contacts'));
    allowed.forEach((person) => push(person, person.source || 'contacts'));
    return rows;
  }, [sources, contacts, allowed]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return candidates.slice(0, 60);
    return candidates
      .filter(
        (person) =>
          person.name.toLowerCase().includes(term) || normalizePhone(person.phone).includes(normalizePhone(term)),
      )
      .slice(0, 60);
  }, [candidates, query]);

  const toggleSource = (key) => {
    setSources((current) =>
      current.includes(key) ? current.filter((source) => source !== key) : [...current, key],
    );
  };

  const togglePerson = (person) => {
    setAllowed((current) =>
      current.some((item) => item.id === person.id)
        ? current.filter((item) => item.id !== person.id)
        : [...current, person],
    );
  };

  const addManual = () => {
    const name = manualName.trim();
    const digits = normalizePhone(manualPhone);
    if (!name || !digits) {
      Alert.alert('Add a person', 'Enter a name and a phone number.');
      return;
    }
    setAllowed((current) => {
      const id = `manual:${digits}`;
      if (current.some((item) => item.id === id)) return current;
      return [...current, { id, name, phone: manualPhone.trim(), source: 'manual' }];
    });
    setManualName('');
    setManualPhone('');
  };

  const persist = async (next) => {
    setSaveError('');
    const saved = await saveFocusMode(next);
    try {
      await authAPI.updateSettings({ focus_mode_enabled: saved.enabled });
      await refreshUser?.();
    } catch (err) {
      setSaveError(err?.response?.data?.error?.message || 'Saved on this phone. Could not sync focus mode to your account.');
    }
    setEnabled(saved.enabled);
    setSources(saved.sources);
    setAllowed(saved.allowed);
    setAllowedApps(Array.isArray(saved.allowedApps) && saved.allowedApps.length ? saved.allowedApps : ['phone', 'whatsapp', 'telegram']);
  };

  const toggleApp = (key) => {
    setAllowedApps((current) =>
      current.includes(key) ? current.filter((app) => app !== key) : [...current, key],
    );
  };

  const applyDnd = async (value) => {
    try {
      const mod = NativeModules.FocusDnd;
      if (!mod) return true;
      const granted = await mod.isPolicyAccessGranted();
      if (!granted) {
        if (value) {
          Alert.alert(
            'Allow Do Not Disturb control',
            'ExamPrep NG needs notification policy access to turn on priority mode. Grant it in Android settings, then turn focus mode on again.',
            [{ text: 'Not now', style: 'cancel' }, { text: 'Open settings', onPress: () => mod.openPolicyAccessSettings() }],
          );
          return false;
        }
        return true;
      }
      await mod.setPriorityMode(value, value ? allowedApps : []);
      return true;
    } catch (_) {
      return true;
    }
  };

  const openDndSettings = () => {
    const mod = NativeModules.FocusDnd;
    if (mod?.openPolicyAccessSettings) { mod.openPolicyAccessSettings(); return; }
    Alert.alert('Do Not Disturb settings', 'Open your phone Settings > Sound > Do Not Disturb, then allow priority interruptions for calls and messages from your focus list.');
  };

  const onToggleEnabled = async (value) => {
    if (value && allowed.length === 0) {
      Alert.alert(
        'Choose who can reach you',
        'Pick at least one person from your contacts or add them by hand, then turn focus mode on.',
      );
      return;
    }
    if (!(await applyDnd(value))) return;
    await persist({ enabled: value, sources, allowed, allowedApps, updatedAt: new Date().toISOString() });
  };

  const onSave = async () => {
    await persist({ enabled, sources, allowed, allowedApps, updatedAt: new Date().toISOString() });
    Alert.alert('Saved', 'Your focus list is saved on this phone.');
  };

  if (!ready) {
    return (
      <View style={[styles.container, { padding: 16 }]}>
        <BackButton />
        <PageSkeleton cards={3} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <BackButton />
      <Text style={styles.title}>Focus mode</Text>
      <Text style={styles.copy}>
        Keep a short list of people you want to reach you. Use it with Do Not Disturb on your phone
        for quiet study time.
      </Text>

      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Focus mode</Text>
            <Text style={styles.rowDetail}>
              {enabled
                ? `${allowed.length} person${allowed.length === 1 ? '' : 's'} on your allow list`
                : 'Off — no allow list in use'}
            </Text>
          </View>
          <Switch
            testID="focus-switch"
            value={enabled}
            onValueChange={onToggleEnabled}
            trackColor={{ false: colors.line, true: colors.brand }}
            thumbColor={colors.white}
            accessibilityLabel="Turn focus mode on or off"
          />
        </View>
      </View>

      <StudentPomodoro />

      <Text style={styles.section}>Where should we look?</Text>
      <View style={styles.card}>
        {SOURCES.map((source) => (
          <TouchableOpacity
            key={source.key}
            style={styles.row}
            onPress={() => toggleSource(source.key)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: sources.includes(source.key) }}
          >
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{source.label}</Text>
              <Text style={styles.rowDetail}>
                {source.key === 'contacts' ? 'People saved on this phone' : 'People you message here'}
              </Text>
            </View>
            <View style={[styles.check, sources.includes(source.key) && styles.checkOn]}>
              {sources.includes(source.key) ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
            </View>
          </TouchableOpacity>
        ))}
        <Text style={styles.hint}>
          WhatsApp and Telegram chats live inside their own apps. Add those people by hand here so
          they stay on your allowed list.
        </Text>
      </View>

      <Text style={styles.section}>Priority apps</Text>
      <View style={styles.card}>
        {APPS.map((app) => (
          <TouchableOpacity
            key={app.key}
            style={styles.row}
            onPress={() => toggleApp(app.key)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allowedApps.includes(app.key) }}
          >
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{app.label}</Text>
              <Text style={styles.rowDetail}>
                {allowedApps.includes(app.key) ? 'Can break through in priority mode' : 'Blocked in priority mode'}
              </Text>
            </View>
            <View style={[styles.check, allowedApps.includes(app.key) && styles.checkOn]}>
              {allowedApps.includes(app.key) ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
            </View>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.dndLink} onPress={openDndSettings}>
          <Text style={styles.link}>Open Do Not Disturb settings</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>
          With focus mode on, Android priority mode lets only the apps and people above break through.
        </Text>
      </View>

      {enabled && sources.includes('contacts') ? (
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Phone contacts</Text>
              <Text style={styles.rowDetail}>
                {loadingContacts ? 'Loading…' : `${contacts.length} contacts found`}
              </Text>
            </View>
            {loadingContacts ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <TouchableOpacity onPress={loadContacts}>
                <Text style={styles.link}>Refresh</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : null}

      <Text style={styles.section}>Who can reach you?</Text>
      <TextInput
        style={styles.input}
        placeholder="Search a name or number"
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
      />
      <View style={styles.card}>
        {filtered.length === 0 ? (
          <Text style={styles.rowDetail}>No contacts here yet. Add someone by hand below.</Text>
        ) : (
          filtered.map((person) => {
            const selected = allowed.some((item) => item.id === person.id);
            return (
              <TouchableOpacity
                key={person.id}
                style={styles.row}
                onPress={() => togglePerson(person)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
              >
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{person.name}</Text>
                  <Text style={styles.rowDetail}>{person.phone || person.source}</Text>
                </View>
                <View style={[styles.check, selected && styles.checkOn]}>
                  {selected ? <Ionicons name="checkmark" size={14} color={colors.white} /> : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.rowTitle}>Add by hand</Text>
        <TextInput
          style={styles.input}
          placeholder="Name"
          placeholderTextColor={colors.muted}
          value={manualName}
          onChangeText={setManualName}
        />
        <TextInput
          style={styles.input}
          placeholder="Phone number"
          placeholderTextColor={colors.muted}
          keyboardType="phone-pad"
          value={manualPhone}
          onChangeText={setManualPhone}
        />
        <TouchableOpacity style={styles.button} onPress={addManual}>
          <Text style={styles.buttonText}>Add person</Text>
        </TouchableOpacity>
      </View>

      {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}
      <TouchableOpacity testID="focus-save" style={styles.saveButton} onPress={onSave}>
        <Text style={styles.buttonText}>Save focus list</Text>
      </TouchableOpacity>
      <Text style={styles.hint}>
        This list stays on this phone. It does not need the internet.
      </Text>
    </ScrollView>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    content: { padding: 20, paddingBottom: 48, backgroundColor: colors.surface },
    centered: { alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 32, lineHeight: 40, fontWeight: '700', color: colors.primaryDark, marginBottom: 8 },
    section: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.primaryDark, marginTop: 24, marginBottom: 10 },
    copy: { ...type.body, color: colors.textBody, lineHeight: 21, marginBottom: 16 },
    card: {
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius.card,
      padding: 16,
      marginBottom: 4,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    rowBody: { flex: 1, paddingRight: 12 },
    rowTitle: { ...type.body, color: colors.primaryDark, fontWeight: '600' },
    rowDetail: { ...type.caption, color: colors.muted, marginTop: 3 },
    hint: { ...type.caption, color: colors.muted, lineHeight: 18, paddingHorizontal: 4, marginTop: 10 },
    check: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkOn: { backgroundColor: colors.brand, borderColor: colors.brand },
    link: { color: colors.brand, fontWeight: '600' },
    dndLink: { paddingVertical: 12 },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius.input,
      color: colors.primaryDark,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
    },
    button: {
      alignSelf: 'flex-start',
      backgroundColor: colors.brand,
      borderRadius: radius.sm,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    saveButton: {
      backgroundColor: colors.brand,
      borderRadius: radius.button,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 24,
    },
    buttonText: { color: colors.white, fontWeight: '700' },
    errorText: { color: colors.danger, fontSize: 13, marginTop: 12, lineHeight: 18 },
  });
