// Pomodoro timer for the Focus screen. It keeps an end time instead of counting
// ticks, so it is still right after the phone sleeps or the app goes to the background.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useScreenTheme } from '../theme';
import { clockText, pomodoroLeftMs } from '../services/studentStats';

const KEY = 'student_pomodoro_v1';
const LENGTHS = [25, 45, 60];

export default function StudentPomodoro() {
  const { colors, styles } = useScreenTheme(makeStyles);
  // endAt is set while running. leftMs holds what was left when paused.
  const [timer, setTimer] = useState({ minutes: 25, endAt: null, leftMs: null });
  const [now, setNow] = useState(Date.now());
  const finishing = useRef(false);

  const save = useCallback((next) => {
    setTimer(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (saved && LENGTHS.includes(saved.minutes)) setTimer({ minutes: saved.minutes, endAt: saved.endAt || null, leftMs: saved.leftMs ?? null });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!timer.endAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    const sub = AppState.addEventListener('change', () => setNow(Date.now()));
    return () => { clearInterval(id); sub.remove(); };
  }, [timer.endAt]);

  const left = pomodoroLeftMs(timer, now);
  const running = Boolean(timer.endAt);

  useEffect(() => {
    if (!running || left > 0 || finishing.current) return;
    finishing.current = true;
    save({ minutes: timer.minutes, endAt: null, leftMs: null });
    Alert.alert('Time is up', `Well done. You finished a ${timer.minutes} minute focus session. Take a short break.`);
    finishing.current = false;
  }, [running, left, timer.minutes, save]);

  const start = () => {
    setNow(Date.now());
    save({ ...timer, endAt: Date.now() + pomodoroLeftMs(timer), leftMs: null });
  };
  const pause = () => save({ ...timer, endAt: null, leftMs: pomodoroLeftMs(timer) });
  const reset = () => save({ minutes: timer.minutes, endAt: null, leftMs: null });
  const pick = (minutes) => { if (!running) save({ minutes, endAt: null, leftMs: null }); };

  const total = timer.minutes * 60000;
  const done = Math.min(100, Math.max(0, ((total - left) / total) * 100));

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Pomodoro timer</Text>
      <Text style={styles.hint}>Study with no distractions until the timer ends.</Text>
      <View style={styles.lengths}>
        {LENGTHS.map((m) => {
          const active = timer.minutes === m;
          return (
            <TouchableOpacity
              key={m}
              style={[styles.length, active && styles.lengthActive, running && !active && styles.lengthOff]}
              onPress={() => pick(m)}
              disabled={running}
              testID={`pomodoro-${m}`}
            >
              <Text style={[styles.lengthText, active && styles.lengthTextActive]}>{m} min</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.clock} testID="pomodoro-clock">{clockText(left)}</Text>
      <View style={styles.track}><View style={[styles.fill, { width: `${done}%` }]} /></View>
      <View style={styles.buttons}>
        {running ? (
          <TouchableOpacity style={styles.primary} onPress={pause} testID="pomodoro-pause">
            <Text style={styles.primaryText}>Pause</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.primary} onPress={start} testID="pomodoro-start">
            <Text style={styles.primaryText}>{timer.leftMs != null && timer.leftMs < total ? 'Resume' : 'Start'}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.secondary} onPress={reset} testID="pomodoro-reset">
          <Text style={[styles.secondaryText, { color: colors.brand }]}>Reset</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 16, marginTop: 16 },
  title: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 12, marginTop: 4 },
  lengths: { flexDirection: 'row', gap: 8, marginTop: 12 },
  length: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  lengthActive: { borderColor: colors.brand, backgroundColor: colors.primarySoft },
  lengthOff: { opacity: 0.5 },
  lengthText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  lengthTextActive: { color: colors.brand },
  clock: { color: colors.primaryDark, fontSize: 48, fontWeight: '700', textAlign: 'center', marginTop: 16, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden', marginTop: 10 },
  fill: { height: '100%', backgroundColor: colors.brand },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 16 },
  primary: { flex: 1, backgroundColor: colors.brand, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: colors.white, fontWeight: '700' },
  secondary: { flex: 1, borderWidth: 1, borderColor: colors.brand, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: colors.surface },
  secondaryText: { fontWeight: '700' },
});
