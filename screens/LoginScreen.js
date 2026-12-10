import React, { useState, useContext, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useScreenTheme } from '../theme';
import { AuthContext } from '../App';
import BrandMark from '../components/BrandMark';
import FigmaButton from '../components/FigmaButton';
import FigmaInput from '../components/FigmaInput';
import { authAPI, errorCode, errorText } from '../services/api';
import { networkMessage } from '../services/authRules';

export default function LoginScreen({ navigation, route }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { login } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (route.params?.notice) setNotice(route.params.notice);
  }, [route.params?.notice]);

  useEffect(() => {
    if (!loading) { setSlowHint(false); return undefined; }
    const id = setTimeout(() => setSlowHint(true), 8000);
    return () => clearTimeout(id);
  }, [loading]);

  const handleLogin = async () => {
    setNotice('');
    if (!email || !password) {
      setNotice('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.login(email.trim().toLowerCase(), password);
      const data = res?.data?.data || {};
      await login(data.token, data.user);
    } catch (err) {
      const status = err?.response?.status;
      if (errorCode(err) === 'ACCOUNT_NOT_VERIFIED') {
        // Send them to the code step with a fresh code instead of a dead end
        navigation.navigate('Register', { email: email.trim().toLowerCase(), step: 'otp', resend: true });
      } else if (!err?.response || status >= 500) {
        setNotice(networkMessage(err) || 'The service is waking up. Please try again in a moment.');
      } else {
        setNotice(errorText(err, 'Invalid email or password.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <BrandMark width={250} height={62} style={styles.logo} />
          <Text style={styles.title}>Log In</Text>
          <Text style={styles.subtitle}>Welcome back! Please login to continue</Text>
        </View>

        {notice ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <FigmaInput
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          placeholder="Enter your email address"
          keyboardType="email-address"
          autoCapitalize="none"
          testID="login-email"
        />
        <FigmaInput
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter your password"
          secureTextEntry
          testID="login-password"
        />

        <TouchableOpacity
          style={styles.forgotLink}
          onPress={() => navigation.navigate('ForgotPassword', { email: email.trim() })}
        >
          <Text style={styles.forgotText}>Forgot your password? <Text style={styles.forgotAccent}>click here</Text></Text>
        </TouchableOpacity>

        <FigmaButton title="Log In" onPress={handleLogin} loading={loading} style={styles.cta} testID="login-submit" />
        {slowHint ? <Text style={styles.hint}>Still waking the server. The first load can take up to a minute. Keep this screen open.</Text> : null}

        <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.link}>
          <Text style={styles.linkText}>Don't have an account? <Text style={styles.linkAccent}>Sign Up</Text></Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      backgroundColor: colors.surface,
      paddingHorizontal: 24,
      paddingTop: 72,
      paddingBottom: 32,
    },
    top: { alignItems: 'center', marginBottom: 28 },
    logo: { marginBottom: 36 },
    title: { fontSize: 36, lineHeight: 44, fontWeight: '700', color: colors.primaryDark, marginBottom: 10, textAlign: 'center' },
    subtitle: { fontSize: 13, lineHeight: 20, color: colors.textBody, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10, textAlign: 'center', lineHeight: 17 },
    notice: { backgroundColor: colors.dangerSoft, borderLeftWidth: 3, borderLeftColor: colors.danger, padding: 12, borderRadius: 8, marginBottom: 16 },
    noticeText: { color: colors.danger, fontSize: 13, lineHeight: 18 },
    forgotLink: { alignSelf: 'flex-start', marginTop: -2, marginBottom: 28 },
    forgotText: { color: colors.textBody, fontSize: 13 },
    forgotAccent: { color: colors.brand, fontWeight: '600' },
    cta: { marginTop: 8 },
    link: { marginTop: 22, alignItems: 'center' },
    linkText: { color: colors.textBody, fontSize: 14 },
    linkAccent: { color: colors.brand, fontWeight: '700' },
  });
