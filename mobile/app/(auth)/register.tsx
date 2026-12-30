import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACCOUNT_TYPES, BANGALORE_AREAS } from '../../constants/config';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';

export default function RegisterScreen() {
  const router = useRouter();
  const { colors, signUp } = useApp();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<string>('Household');
  const [area, setArea] = useState<string>(BANGALORE_AREAS[0]);
  const [includeDemo, setIncludeDemo] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    if (!username.trim() || !email.trim() || password.length < 4) {
      setError('Enter a username, valid email, and password (4+ characters).');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signUp({
        username: username.trim(),
        email: email.trim(),
        password,
        display_name: displayName.trim() || username.trim(),
        area,
        account_type: accountType,
        include_demo: includeDemo,
      });
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.ink }]}>Create FoodWise Account</Text>
          <Text style={[styles.sub, { color: colors.muted }]}>
            Your kitchen, restaurant, or mart syncs across web and mobile.
          </Text>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            {error ? (
              <View style={[styles.errBox, { backgroundColor: colors.redSoft }]}>
                <Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.muted }]}>Account Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {ACCOUNT_TYPES.map((t) => {
                const active = accountType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setAccountType(t)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.green : colors.bg,
                        borderColor: active ? colors.green : colors.line,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '700' }}>
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: colors.muted }]}>Username</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholder="e.g. ananya_kitchen"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Display Name</Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Ananya's Kitchen"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="At least 4 characters"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Bangalore Area (NGO Matching)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {BANGALORE_AREAS.slice(0, 8).map((a) => {
                const active = area === a;
                return (
                  <Pressable
                    key={a}
                    onPress={() => setArea(a)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.teal : colors.bg,
                        borderColor: active ? colors.teal : colors.line,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '600' }}>
                      {a.split('(')[0].trim()}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.switchRow}>
              <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 }}>
                Include starter demo items
              </Text>
              <Switch
                value={includeDemo}
                onValueChange={setIncludeDemo}
                trackColor={{ true: colors.green }}
              />
            </View>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.green, opacity: loading ? 0.7 : 1 }]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Create Account</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.bottomRow}>
            <Text style={{ color: colors.muted }}>Already have an account? </Text>
            <Link href="/(auth)/login">
              <Text style={{ color: colors.green, fontWeight: '700' }}>Sign in</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, padding: Spacing.xl, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 13, marginBottom: Spacing.lg, marginTop: 4 },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.xl },
  errBox: { padding: 10, borderRadius: Radius.sm, marginBottom: Spacing.md },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 16,
  },
  primaryBtn: { borderRadius: Radius.md, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  bottomRow: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.lg },
});
