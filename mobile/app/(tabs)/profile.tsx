import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { updateProfile } from '../../services/authService';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, user, isAuthenticated, signOut, refreshDashboard } = useApp();
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateProfile({ display_name: displayName.trim() });
      await refreshDashboard();
      setEditing(false);
      Alert.alert('Saved', 'Profile updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  const initials = (user?.display_name || 'FW').slice(0, 2).toUpperCase();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: Spacing.lg }}>
      <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
        <View style={[styles.avatar, { backgroundColor: colors.green }]}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.ink }]}>
            {user?.display_name || 'Guest Kitchen'}
          </Text>
          <Text style={[styles.meta, { color: colors.muted }]}>
            @{user?.username || 'demo'} · {user?.account_type || 'Household'}
          </Text>
          <Text style={[styles.meta, { color: colors.muted }]}>{user?.email || 'demo@foodwise.local'}</Text>
        </View>
        <Pressable onPress={() => setEditing((v) => !v)}>
          <Ionicons name="create-outline" size={20} color={colors.green} />
        </Pressable>
      </View>

      {editing ? (
        <View style={[styles.editCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <Text style={[styles.label, { color: colors.muted }]}>Display Name</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
          />
          <Pressable
            onPress={handleSaveName}
            disabled={saving}
            style={[styles.saveBtn, { backgroundColor: colors.green }]}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>
              {saving ? 'Saving...' : 'Save Profile'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
        {[
          { icon: 'notifications-outline' as const, label: 'Notifications & Alerts', route: '/notifications' as const },
          { icon: 'bar-chart-outline' as const, label: 'Waste Analytics', route: '/analytics' as const },
          { icon: 'flash-outline' as const, label: 'At-Risk Rescue & Recipes', route: '/at-risk' as const },
          { icon: 'settings-outline' as const, label: 'Kitchen & App Settings', route: '/settings' as const },
        ].map((item, idx) => (
          <Pressable
            key={item.route}
            onPress={() => router.push(item.route)}
            style={[
              styles.menuRow,
              idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
            ]}
          >
            <Ionicons name={item.icon} size={20} color={colors.green} />
            <Text style={[styles.menuLabel, { color: colors.ink }]}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>

      {isAuthenticated ? (
        <Pressable
          onPress={handleSignOut}
          style={[styles.authBtn, { backgroundColor: colors.redSoft }]}
        >
          <Text style={{ color: colors.red, fontWeight: '800', fontSize: 15 }}>Sign Out</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => router.push('/(auth)/login')}
          style={[styles.authBtn, { backgroundColor: colors.green }]}
        >
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Sign In / Switch Account</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '800' },
  meta: { fontSize: 12, marginTop: 2 },
  editCard: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  saveBtn: { borderRadius: Radius.sm, paddingVertical: 11, alignItems: 'center' },
  menuCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    marginBottom: Spacing.xl,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.lg,
    gap: 12,
  },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  authBtn: {
    borderRadius: Radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
});
