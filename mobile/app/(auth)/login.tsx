import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';

export default function LoginScreen() {
  const router = useRouter();
  const { colors, signIn, continueAsGuest } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      setError('Enter your username/email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signIn(identifier.trim(), password);
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    setLoading(true);
    setError(null);
    try {
      await continueAsGuest();
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to FoodWise server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <View style={[styles.logo, { backgroundColor: colors.green }]}>
              <Text style={styles.logoText}>F</Text>
            </View>
            <View>
              <Text style={[styles.brandTitle, { color: colors.ink }]}>foodwise</Text>
              <Text style={[styles.brandSub, { color: colors.muted }]}>
                Sign in to sync your kitchen
              </Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            {error ? (
              <View style={[styles.errBox, { backgroundColor: colors.redSoft }]}>
                <Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.muted }]}>Username or Email</Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="demo or you@example.com"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Enter password"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Link href="/(auth)/forgot-password" style={styles.forgotLink}>
              <Text style={{ color: colors.green, fontWeight: '600', fontSize: 13 }}>
                Forgot password?
              </Text>
            </Link>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.green, opacity: loading ? 0.7 : 1 }]}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Sign In</Text>
              )}
            </Pressable>

            <Pressable
              style={[styles.secondaryBtn, { borderColor: colors.line }]}
              onPress={handleGuest}
              disabled={loading}
            >
              <Text style={[styles.secondaryText, { color: colors.ink }]}>
                Continue in Guest Kitchen
              </Text>
            </Pressable>
          </View>

          <View style={styles.bottomRow}>
            <Text style={{ color: colors.muted }}>New to FoodWise? </Text>
            <Link href="/(auth)/register">
              <Text style={{ color: colors.green, fontWeight: '700' }}>Create an account</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: Spacing.xl },
  logo: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  brandTitle: { fontSize: 24, fontWeight: '800' },
  brandSub: { fontSize: 13 },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.xl },
  errBox: { padding: 10, borderRadius: Radius.sm, marginBottom: Spacing.md },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  forgotLink: { alignSelf: 'flex-end', marginTop: 10, marginBottom: 16 },
  primaryBtn: { borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryText: { fontSize: 14, fontWeight: '700' },
  bottomRow: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xl },
});
