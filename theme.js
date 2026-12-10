// ExamPrep NG design tokens — rebuilt from Figma Hi-Fi (mobile) source of truth.
// User direction: follow Figma exactly (Hi - Fidelity UI + Components), including
// exact colors, logo, components, and screen details.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const palettes = {
  light: {
    // Figma exact colors
    brand: '#0866F5',
    primary: '#2456D8',
    primaryDark: '#031D57',
    primaryDeep: '#274892',
    primarySoft: '#DCEBFF',
    primaryPale: '#B5D1F8',
    primaryMid: '#83B7FF',
    primaryLine: '#0755D9',

    ink: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    surfaceAlt: '#F5F7FA',
    surfaceSoft: '#F3F5F9',
    line: '#E2E7EF',
    lineSoft: '#DCEBFF',

    text: '#031D57',
    textBody: '#252B38',
    muted: '#70798A',
    faint: '#8A93A3',
    dim: '#979797',
    subtle: '#A0A8B5',
    white: '#FFFFFF',
    black: '#000000',

    // Legacy token names mapped to Figma blues so existing screens stay on-palette
    teal: '#0866F5',
    tealDeep: '#031D57',
    tealSoft: '#DCEBFF',
    tealFaint: '#EEF4FF',
    tealGlow: '#83B7FF40',
    mint: '#83B7FF',
    blue: '#0866F5',
    blueSoft: '#DCEBFF',

    success: '#43A047',
    successSoft: '#CCF7DB',
    successDeep: '#1A771E',
    successBright: '#15ED1E',

    amber: '#F59E0B',
    amberSoft: '#FFF7D6',
    amberStrong: '#B45309',
    amberDeep: '#E0A63C',
    amberBg: '#FFF7D6',
    amberBorder: '#FFE62E',
    yellow: '#FFE62E',

    danger: '#DC4545',
    dangerSoft: '#FCDEDE',
    // stays dark navy in both themes, for hero cards with white text
    navy: '#031D57',
    track: '#E8EEF8',
    correctBg: '#F8FCF8',
    correctLine: '#BFE7C5',
    wrongBg: '#FFF9F9',
    wrongLine: '#F2CACA',
  },
  dark: {
    // Figma is light; dark kept as safe mapping using same brand hues.
    brand: '#4C8DFF',
    primary: '#4C8DFF',
    primaryDark: '#DCEBFF',
    primaryDeep: '#83B7FF',
    primarySoft: '#12305F',
    primaryPale: '#1B3E73',
    primaryMid: '#83B7FF',
    primaryLine: '#4C8DFF',
    ink: '#0A1020',
    surface: '#121A2A',
    surfaceRaised: '#172235',
    surfaceAlt: '#101827',
    surfaceSoft: '#1A2436',
    line: '#24324A',
    lineSoft: '#2B3C59',
    text: '#F5F8FF',
    textBody: '#D7E1F3',
    muted: '#AAB6CC',
    faint: '#8F9BB2',
    dim: '#7F8CA3',
    subtle: '#6F7D94',
    white: '#FFFFFF',
    black: '#000000',
    teal: '#4C8DFF',
    tealDeep: '#83B7FF',
    tealSoft: '#12305F',
    tealFaint: '#0F2548',
    tealGlow: '#4C8DFF30',
    mint: '#83B7FF',
    blue: '#4C8DFF',
    blueSoft: '#12305F',
    success: '#43A047',
    successSoft: '#16351D',
    successDeep: '#7BE08A',
    successBright: '#15ED1E',
    amber: '#F59E0B',
    amberSoft: '#3A2C0A',
    amberStrong: '#FFD36A',
    amberDeep: '#E0A63C',
    amberBg: '#3A2C0A',
    amberBorder: '#6B5312',
    yellow: '#FFE62E',
    danger: '#F06A6A',
    dangerSoft: '#3A1717',
    navy: '#0F2548',
    track: '#24324A',
    correctBg: '#12291A',
    correctLine: '#2E6B3A',
    wrongBg: '#2A1414',
    wrongLine: '#6B2A2A',
  },
};

const THEME_KEY = 'exam_theme_mode';
const ThemeContext = createContext({
  mode: 'light', resolvedMode: 'light', isDark: false, colors: palettes.light, setMode: () => {}, toggleMode: () => {},
});
const validModes = ['light', 'dark', 'system'];

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState('light');
  const [systemScheme, setSystemScheme] = useState(() => Appearance.getColorScheme?.() || 'light');
  useEffect(() => {
    let active = true;
    (async () => { try { const saved = await AsyncStorage.getItem(THEME_KEY); if (active && validModes.includes(saved)) setModeState(saved); } catch (_) {} })();
    const subscription = Appearance.addChangeListener?.(({ colorScheme }) => { if (active) setSystemScheme(colorScheme || 'light'); });
    return () => { active = false; subscription?.remove?.(); };
  }, []);
  const setMode = useCallback(async (next) => {
    if (!validModes.includes(next)) return;
    setModeState(next);
    try { await AsyncStorage.setItem(THEME_KEY, next); } catch (_) {}
  }, []);
  const resolvedMode = mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const colors = palettes[resolvedMode];
  const value = useMemo(() => ({ mode, resolvedMode, isDark: resolvedMode === 'dark', colors, setMode, toggleMode: () => setMode(resolvedMode === 'dark' ? 'light' : 'dark') }), [mode, resolvedMode, colors, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export function useScreenTheme(factory) { const theme = useTheme(); const styles = useMemo(() => factory(theme.colors), [factory, theme.colors]); return { ...theme, styles }; }
export const colors = palettes.light;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999, input: 12, button: 12, card: 16 };
export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32 };
export const motion = { fast: 160, medium: 320, enter: 320 };
export const type = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.2 },
  heading: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  title: { fontSize: 18, lineHeight: 26, fontWeight: '700' },
  section: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.5 },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: 11, lineHeight: 15, fontWeight: '400' },
  button: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
};
