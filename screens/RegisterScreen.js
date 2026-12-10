import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useScreenTheme } from '../theme';
import BrandMark from '../components/BrandMark';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import { authAPI, errorCode, errorText } from '../services/api';
import { OTP_RESEND_SECONDS, PASSWORD_HINT, networkMessage, otpErrorMessage, passwordProblem, phoneProblem } from '../services/authRules';

const err = (e, fallback) => networkMessage(e) || errorText(e, fallback);

const EMPTY_DIGITS = ['', '', '', '', '', ''];

export default function RegisterScreen({ navigation, route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const params = route?.params || {};

  const [step, setStep] = useState(params.step === 'otp' && params.email ? 'otp' : 'details'); // details | otp
  const [form, setForm] = useState({
    full_name: '',
    email: params.email || '',
    phone: '',
    password: '',
    role: params.role === 'teacher' ? 'teacher' : 'student',
  });
  const [digits, setDigits] = useState(EMPTY_DIGITS);
  const [loading, setLoading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [notice, setNotice] = useState(null); // { text, ok }
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const inputs = useRef([]);
  const code = digits.join('');

  useEffect(() => {
    if (!loading) { setSlowHint(false); return undefined; }
    const id = setTimeout(() => setSlowHint(true), 8000);
    return () => clearTimeout(id);
  }, [loading]);

  // The backend only sends one code a minute, so the resend link waits too
  useEffect(() => {
    if (step === 'otp') setCooldown(OTP_RESEND_SECONDS);
  }, [step]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const sendFreshCode = async (email) => {
    setResending(true);
    try {
      await authAPI.resendOtp(email);
      setNotice({ text: `If ${email} still needs verifying, a fresh code is on its way. Check your email.`, ok: true });
    } catch (e) {
      setNotice({ text: err(e, 'Could not resend the code.'), ok: false });
    } finally {
      setResending(false);
      setCooldown(OTP_RESEND_SECONDS);
    }
  };

  // Login sends unverified users here with { email, step: 'otp' } and we send them a new code
  useEffect(() => {
    if (params.role === 'teacher' || params.role === 'student') {
      setForm((s) => ({ ...s, role: params.role }));
    }
    if (params.step === 'otp' && params.email) {
      const email = String(params.email).trim().toLowerCase();
      setForm((s) => ({ ...s, email }));
      setDigits(EMPTY_DIGITS);
      setStep('otp');
      setCooldown(OTP_RESEND_SECONDS);
      if (params.resend) sendFreshCode(email);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params]);

  const setField = (key) => (v) => setForm((s) => ({ ...s, [key]: v }));

  const submitDetails = async () => {
    setNotice(null);
    if (!form.full_name.trim() || !form.email.trim() || !form.password) {
      setNotice({ text: 'Please enter your full name, email and password.', ok: false });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setNotice({ text: 'Enter a valid email address.', ok: false });
      return;
    }
    const problem = phoneProblem(form.phone) || passwordProblem(form.password);
    if (problem) {
      setNotice({ text: problem, ok: false });
      return;
    }
    setLoading(true);
    try {
      const email = form.email.trim().toLowerCase();
      const phone = form.phone.replace(/\s+/g, '');
      const res = await authAPI.register({
        full_name: form.full_name.trim(),
        email,
        password: form.password,
        ...(phone ? { phone } : {}),
        role: form.role,
      });
      const sent = res?.data?.data?.email_sent !== false;
      setForm((s) => ({ ...s, email }));
      setNotice(sent
        ? { text: `We sent a 6-digit code to ${email}.`, ok: true }
        : { text: "Your account was created, but we couldn't send the code. Tap Resend when the timer ends.", ok: false });
      setStep('otp');
    } catch (e) {
      if (errorCode(e) === 'EMAIL_ALREADY_REGISTERED') {
        setNotice({ text: 'An account with this email already exists. Log in, or verify it if you have not yet.', ok: false });
      } else {
        setNotice({ text: err(e, 'Registration failed. Please try again.'), ok: false });
      }
    } finally {
      setLoading(false);
    }
  };

  const setDigit = (index, value) => {
    const numbers = value.replace(/\D/g, '');
    const next = [...digits];
    if (numbers.length > 1) {
      numbers
        .slice(0, 6 - index)
        .split('')
        .forEach((digit, offset) => {
          next[index + offset] = digit;
        });
      setDigits(next);
      inputs.current[Math.min(index + numbers.length, 5)]?.focus();
      return;
    }
    next[index] = numbers;
    setDigits(next);
    if (numbers && index < 5) inputs.current[index + 1]?.focus();
  };

  const onDigitKey = (index, event) => {
    if (event.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputs.current[index - 1]?.focus();
    }
  };

  const submitOtp = async () => {
    setNotice(null);
    if (code.length !== 6) {
      setNotice({ text: 'Enter all 6 digits of the code we sent.', ok: false });
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.verifyOtp(form.email.trim().toLowerCase(), code);
      const data = res?.data?.data || {};
      navigation.replace('Verified', { token: data.token, user: data.user, notice: data.user?.role === 'teacher' ? (res?.data?.message || 'Teacher accounts unlock after admin approval.') : '' });
    } catch (e) {
      const c = errorCode(e);
      if (c === 'OTP_TOO_MANY_ATTEMPTS' || c === 'OTP_EXPIRED') setDigits(EMPTY_DIGITS);
      setNotice({ text: otpErrorMessage(e, 'Incorrect or expired code. Please try again.'), ok: false });
    } finally {
      setLoading(false);
    }
  };

  const resendCode = () => {
    if (cooldown > 0 || resending) return;
    setNotice(null);
    setDigits(EMPTY_DIGITS);
    sendFreshCode(form.email.trim().toLowerCase());
  };

  const isTeacher = form.role === 'teacher';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <BrandMark width={250} height={62} style={styles.logo} />
          <Text style={styles.title}>{step === 'otp' ? 'Enter Verification Code' : 'Create Account'}</Text>
          {step === 'otp' ? (
            <Text style={styles.subtitle}>We’ve sent a 6-digit code to {form.email || 'your email'}</Text>
          ) : null}
        </View>

        {notice ? (
          <View style={[styles.notice, notice.ok && styles.noticeOk]}>
            <Text style={[styles.noticeText, notice.ok && styles.noticeTextOk]}>{notice.text}</Text>
          </View>
        ) : null}

        {step === 'otp' ? (
          <>
            <View style={styles.codeRow}>
              {digits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(node) => {
                    inputs.current[index] = node;
                  }}
                  style={[styles.codeBox, digit ? styles.codeBoxFilled : null]}
                  value={digit}
                  onChangeText={(value) => setDigit(index, value)}
                  onKeyPress={(event) => onDigitKey(index, event)}
                  keyboardType="number-pad"
                  maxLength={6}
                  textAlign="center"
                  selectTextOnFocus
                  autoFocus={index === 0}
                  testID={`register-otp-${index}`}
                />
              ))}
            </View>
            <FigmaButton title="Verify & Continue" onPress={submitOtp} loading={loading} style={styles.cta} testID="register-verify" />
            {slowHint ? <Text style={styles.hint}>Still waking the server. The first load can take up to a minute. Keep this screen open.</Text> : null}
            <TouchableOpacity testID="register-resend" style={styles.link} onPress={resendCode} disabled={loading || resending || cooldown > 0}>
              <Text style={[styles.linkText, cooldown <= 0 && !resending && styles.linkAccent]}>
                {resending ? 'Sending…' : cooldown > 0 ? `Resend (${cooldown} s)` : 'Resend code'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity testID="register-change-email" style={styles.link} onPress={() => { setNotice(null); setStep('details'); }}>
              <Text style={styles.linkText}>Wrong email? <Text style={styles.linkAccent}>Go back</Text></Text>
            </TouchableOpacity>

          </>
        ) : (
          <>
            <Text style={styles.roleLabel}>I am a</Text>
            <View style={styles.roleRow}>
              {[['student', 'Student', 'school-outline'], ['teacher', 'Teacher', 'easel-outline']].map(([value, label, icon]) => {
                const active = form.role === value;
                return (
                  <TouchableOpacity
                    key={value}
                    testID={`register-role-${value}`}
                    style={[styles.roleChip, active && styles.roleChipActive]}
                    onPress={() => setField('role')(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons name={icon} size={18} color={active ? colors.white : colors.primaryDark} />
                    <Text style={[styles.roleText, active && styles.roleTextActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {isTeacher ? (
              <View style={styles.teacherNote}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primaryDark} />
                <Text style={styles.teacherNoteText}>
                  Teacher accounts need admin approval. You can log in once you verify your email, and teacher tools unlock after an admin approves you.
                </Text>
              </View>
            ) : null}
            <FigmaInput
              label="Full name"
              value={form.full_name}
              onChangeText={setField('full_name')}
              placeholder="Enter your full name"
              autoCapitalize="words"
              maxLength={100}
              testID="register-full-name"
            />
            <FigmaInput
              label="Email Address"
              value={form.email}
              onChangeText={setField('email')}
              placeholder="Enter your email address"
              keyboardType="email-address"
              testID="register-email"
            />
            <FigmaInput
              label="Phone Number (optional)"
              value={form.phone}
              onChangeText={setField('phone')}
              placeholder="e.g. 08031234567"
              keyboardType="phone-pad"
              autoCapitalize="none"
              testID="register-phone"
            />
            <FigmaInput
              label="Password"
              value={form.password}
              onChangeText={setField('password')}
              placeholder="Enter your password"
              secureTextEntry
              testID="register-password"
            />
            <Text style={styles.hint}>{PASSWORD_HINT}</Text>
            <FigmaButton title={isTeacher ? 'Create Teacher Account' : 'Create Account'} onPress={submitDetails} loading={loading} style={styles.cta} testID="register-submit" />
            {slowHint ? <Text style={styles.hint}>Still waking the server. The first load can take up to a minute. Keep this screen open.</Text> : null}
            <TouchableOpacity onPress={() => navigation.navigate('Login')} style={styles.link}>
              <Text style={styles.linkText}>
                I already have an account? <Text style={styles.linkAccent}>Log in</Text>
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      backgroundColor: colors.surface,
      paddingHorizontal: 24,
      paddingTop: 56,
      paddingBottom: 32,
    },
    top: { alignItems: 'center', marginBottom: 24 },
    logo: { marginBottom: 24 },
    title: { fontSize: 36, lineHeight: 44, fontWeight: '700', color: colors.primaryDark, marginBottom: 10, textAlign: 'center' },
    subtitle: { fontSize: 13, lineHeight: 20, color: colors.textBody, textAlign: 'center', paddingHorizontal: 12 },
  hint: { color: colors.muted, fontSize: 12, marginTop: -6, marginBottom: 4, paddingHorizontal: 2 },
    notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 16 },
    noticeOk: { backgroundColor: colors.primarySoft, borderLeftColor: colors.brand },
    noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
    noticeTextOk: { color: colors.primaryDark },
    cta: { marginTop: 10 },
    link: { marginTop: 18, alignItems: 'center' },
    linkText: { color: colors.textBody, fontSize: 14 },
    linkAccent: { color: colors.brand, fontWeight: '700' },
    codeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginVertical: 16 },
    // minWidth 0 lets the six boxes share the row in a browser, where inputs have a wide default size
    codeBox: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 0,
      height: 52,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      color: colors.primaryDark,
      fontSize: 20,
      fontWeight: '700',
    },
    codeBoxFilled: { borderColor: colors.primary },
    roleLabel: { color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 8 },
    roleRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    roleChip: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    roleChipActive: { backgroundColor: colors.navy, borderColor: colors.primaryDark },
    roleText: { color: colors.primaryDark, fontSize: 15, fontWeight: '600' },
    roleTextActive: { color: colors.white },
    teacherNote: { flexDirection: 'row', gap: 8, backgroundColor: colors.primarySoft, borderRadius: 10, padding: 12, marginBottom: 14 },
    teacherNoteText: { flex: 1, color: colors.primaryDark, fontSize: 13, lineHeight: 18 },
  });
