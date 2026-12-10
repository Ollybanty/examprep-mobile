import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import { classesAPI, errorText, unwrap, unwrapList } from '../services/api';
import { formatDate } from '../services/studentStats';
import { nameOf } from '../services/ui';
import FigmaButton from '../components/FigmaButton';
import BackButton from '../components/BackButton';

export default function ClassJoinScreen({ navigation }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [code, setCode] = useState('');
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadClasses = async () => {
    try {
      setClasses(unwrapList(await classesAPI.list(), 'classes'));
    } catch (_) {
      setClasses([]);
    }
  };

  useEffect(() => { loadClasses(); }, []);

  const join = async () => {
    // The server only accepts 6 letters or numbers
    if (!/^[A-Z0-9]{6}$/.test(code.trim())) {
      Alert.alert('Enter a code', 'The join code is 6 letters or numbers. Ask your teacher for it.');
      return;
    }
    setLoading(true);
    try {
      const payload = unwrap(await classesAPI.join(code.trim()));
      await loadClasses();
      Alert.alert('Joined!', `You are now in ${nameOf(payload.class)}.`, [
        { text: 'OK', onPress: () => navigation.navigate('Class', { class: payload.class }) },
      ]);
      setCode('');
    } catch (err) {
      Alert.alert('Could not join', errorText(err, 'Check the code and try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <BackButton />
      <Text style={styles.eyebrow}>CLASSROOM</Text>
      <Text style={styles.title}>Join a Class</Text>
      <Text style={styles.subtext}>Enter the code your teacher shared. New assignments will show up here.</Text>

      <View style={styles.joinBox}>
        <Text style={styles.inputLabel}>Class code</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. PHY7K2"
          placeholderTextColor={colors.faint}
          value={code}
          onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          testID="class-join-code"
        />
        <FigmaButton title="Join Class" onPress={join} loading={loading} style={{ marginTop: 14 }} testID="class-join-submit" />
      </View>

      <Text style={styles.sectionTitle}>Your classes</Text>
      {classes.length === 0 && (
        <View style={styles.emptyCard}>
          <Ionicons name="people-outline" size={34} color={colors.primaryMid} />
          <Text style={styles.emptyTitle}>No classes yet</Text>
          <Text style={styles.emptyText}>You have not joined a class yet.</Text>
        </View>
      )}
      {classes.map((cls) => (
        <TouchableOpacity key={cls._id} style={styles.card} activeOpacity={0.85} onPress={() => navigation.navigate('Class', { class: cls })}>
          <View style={styles.cardIcon}><Ionicons name="school-outline" size={20} color={colors.brand} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{nameOf(cls)}</Text>
            <Text style={styles.cardMeta}>
              {cls.subject ? `${nameOf(cls.subject)} · ` : ''}{cls.teacher?.full_name ? `Teacher: ${cls.teacher.full_name}` : 'Class'}
            </Text>
            {cls.joined_at ? <Text style={styles.cardMeta}>Joined {formatDate(cls.joined_at)}</Text> : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, padding: 16 },
  eyebrow: { color: colors.brand, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6, marginTop: 8 },
  title: { fontSize: 30, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  subtext: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 18 },
  joinBox: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.line, marginBottom: 20 },
  inputLabel: { color: colors.primaryDark, fontSize: 13, fontWeight: '600', marginBottom: 8 },
  input: { backgroundColor: colors.surface, color: colors.primaryDark, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 18, letterSpacing: 3, textAlign: 'center', fontWeight: '700' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.primaryDark, marginBottom: 10 },
  emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.primaryDark, fontSize: 17, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  emptyText: { color: colors.muted, textAlign: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  cardIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  cardTitle: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  cardMeta: { color: colors.muted, fontSize: 12, marginTop: 4 },
});
