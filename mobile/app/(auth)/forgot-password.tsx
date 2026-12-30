import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { confirmPasswordReset, requestPasswordReset } from '../../services/authService';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useApp();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async () => {
    if (!email.trim()) {
      setError('Enter your registered email.');
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await requestPasswordReset(email.trim());
      setMessage(res.message);
      setStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!code.trim() || newPassword.length < 4) {
      setError('Enter the 6-digit code and new password (4+ chars).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await confirmPasswordReset(email.trim(), code.trim(), newPassword);
      setMessage(res.message);
      setTimeout(() => router.replace('/(auth)/login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable onPress={() => router.back()} style={{ marginBottom: Spacing.lg }}>
          <Text style={{ color: colors.green, fontWeight: '700' }}>← Back to Sign In</Text>
        </Pressable>

        <Text style={[styles.title, { color: colors.ink }]}>Reset Password</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          We will send a 6-digit verification code if SMTP email is configured on your server.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
          {error ? (
            <View style={[styles.box, { backgroundColor: colors.redSoft }]}>
              <Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text>
            </View>
          ) : null}
          {message ? (
            <View style={[styles.box, { backgroundColor: colors.greenSoft }]}>
              <Text style={{ color: colors.greenDark, fontSize: 13 }}>{message}</Text>
            </View>
          ) : null}

          <Text style={[styles.label, { color: colors.muted }]}>Registered Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
          />

          {step === 'confirm' ? (
            <>
              <Text style={[styles.label, { color: colors.muted }]}>6-Digit Code</Text>
              <TextInput
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                placeholder="123456"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
              />

              <Text style={[styles.label, { color: colors.muted }]}>New Password</Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="At least 4 characters"
                placeholderTextColor={colors.muted}
                style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
              />
            </>
          ) : null}

          <Pressable
            style={[styles.btn, { backgroundColor: colors.green, opacity: loading ? 0.7 : 1 }]}
            onPress={step === 'request' ? handleRequest : handleConfirm}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>
                {step === 'request' ? 'Send Reset Code' : 'Update Password'}
              </Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, padding: Spacing.xl, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 13, marginTop: 4, marginBottom: Spacing.lg, lineHeight: 19 },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.xl },
  box: { padding: 10, borderRadius: Radius.sm, marginBottom: Spacing.md },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  btn: { borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.xl },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
