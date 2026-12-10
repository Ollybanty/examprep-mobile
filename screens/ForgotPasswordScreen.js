import React, { useRef, useState } from 'react';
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
import { useScreenTheme } from '../theme';
import BrandMark from '../components/BrandMark';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import { authAPI, errorText } from '../services/api';
import { PASSWORD_HINT, networkMessage, otpErrorMessage, passwordProblem } from '../services/authRules';

const err = (e, fallback) => networkMessage(e) || errorText(e, fallback);

export default function ForgotPasswordScreen({ navigation, route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const [step, setStep] = useState('email'); // email | reset
  const [email, setEmail] = useState(route.params?.email || '');
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);
  const inputs = useRef([]);
  const code = digits.join('');

  const setDigit = (index, value) => {
    const numbers = value.replace(/\D/g, '');
    const next = [...digits];
    if (numbers.length > 1) {
      numbers.slice(0, 6 - index).split('').forEach((digit, offset) => { next[index + offset] = digit; });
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

  const sendCode = async () => {
    setNotice(null);
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setNotice({ text: 'Enter a valid email address.', ok: false });
      return;
    }
    setLoading(true);
    try {
      await authAPI.forgotPassword(value);
      setEmail(value);
      setStep('reset');
      setNotice({ text: 'We sent a 6-digit code to your email.', ok: true });
    } catch (e) {
      setNotice({ text: err(e, 'Could not send reset code. Please try again.'), ok: false });
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    setNotice(null);
    if (code.length !== 6) { setNotice({ text: 'Enter the 6-digit code.', ok: false }); return; }
    const problem = passwordProblem(newPassword, 'New password');
    if (problem) { setNotice({ text: problem, ok: false }); return; }
    if (newPassword !== confirmPassword) { setNotice({ text: 'Passwords do not match.', ok: false }); return; }
    setLoading(true);
    try {
      await authAPI.resetPassword(email.trim().toLowerCase(), code, newPassword);
      navigation.navigate('Login', { notice: 'Password reset successful. Please log in with your new password.' });
    } catch (e) {
      setNotice({ text: otpErrorMessage(e, 'Could not reset password. Please try again.'), ok: false });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <BrandMark width={180} height={45} style={{ marginBottom: 24 }} />
          <Text style={styles.title}>Forgot password</Text>
          <Text style={styles.subtitle}>
            Enter the email associated with your account{'\n'}and we will send a code to confirm your identity
          </Text>
        </View>

        {notice ? (
          <View style={[styles.notice, notice.ok && styles.noticeOk]}>
            <Text style={[styles.noticeText, notice.ok && styles.noticeTextOk]}>{notice.text}</Text>
          </View>
        ) : null}

        <FigmaInput label="Email address" value={email} onChangeText={setEmail} placeholder="Enter your email address" keyboardType="email-address" />

        {step === 'email' ? (
          <FigmaButton title="Continue" onPress={sendCode} loading={loading} style={{ marginTop: 8 }} />
        ) : (
          <>
            <Text style={styles.label}>Enter code</Text>
            <View style={styles.codeRow}>
              {digits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(node) => { inputs.current[index] = node; }}
                  style={[styles.codeBox, digit ? styles.codeBoxFilled : null]}
                  value={digit}
                  onChangeText={(value) => setDigit(index, value)}
                  onKeyPress={(event) => onDigitKey(index, event)}
                  keyboardType="number-pad"
                  maxLength={6}
                  textAlign="center"
                  selectTextOnFocus
                />
              ))}
            </View>
            <FigmaInput label="New password" value={newPassword} onChangeText={setNewPassword} placeholder="Enter a new password" secureTextEntry />
            <Text style={styles.hint}>{PASSWORD_HINT}</Text>
            <FigmaInput label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter password" secureTextEntry />
            <FigmaButton title="Reset password" onPress={resetPassword} loading={loading} style={{ marginTop: 8 }} />
            <TouchableOpacity style={styles.link} onPress={sendCode} disabled={loading}>
              <Text style={styles.linkText}>Resend code</Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity style={styles.link} onPress={() => navigation.navigate('Login')}>
          <Text style={styles.linkText}>Back to <Text style={styles.linkAccent}>Log in</Text></Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: colors.surface, paddingHorizontal: 24, paddingTop: 56, paddingBottom: 32 },
  top: { alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '700', color: colors.primaryDark, marginBottom: 10, textAlign: 'center' },
  subtitle: { fontSize: 13, lineHeight: 20, color: colors.textBody, textAlign: 'center', paddingHorizontal: 8 },
  notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 16 },
  noticeOk: { backgroundColor: colors.primarySoft, borderLeftColor: colors.brand },
  noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
  noticeTextOk: { color: colors.primaryDark },
  label: { color: colors.primaryDark, fontSize: 14, fontWeight: '600', marginBottom: 10, marginTop: 4 },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 16 },
  codeBox: { flex: 1, minWidth: 0, paddingHorizontal: 0, height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.primaryDark, fontSize: 20, fontWeight: '700' },
  codeBoxFilled: { borderColor: colors.primary },
  link: { marginTop: 18, alignItems: 'center' },
  hint: { color: colors.muted, fontSize: 12, marginTop: -6, marginBottom: 10, paddingHorizontal: 2 },
  linkText: { color: colors.textBody, fontSize: 14 },
  linkAccent: { color: colors.brand, fontWeight: '700' },
});
