import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { NotificationPreferences, SageReminder } from '../types/api';
import { EmptyState } from '../components/EmptyState';
import {
  dismissSageReminder,
  getNotificationsFeed,
  readAllSageReminders,
  updateNotificationPreferences,
} from '../services/foodwiseService';

export default function NotificationsScreen() {
  const { colors, refreshDashboard } = useApp();
  const [reminders, setReminders] = useState<SageReminder[]>([]);
  const [ngoLogs, setNgoLogs] = useState<
    { id: number; item_name: string; ngo_name: string; sent_at: string; status: string }[]
  >([]);
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    expiry_reminders: true,
    surplus_alerts: true,
    ngo_updates: true,
    daily_digest: false,
  });
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getNotificationsFeed();
      setReminders(res.reminders);
      setNgoLogs(res.ngo_notifications);
      setPrefs(res.preferences);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const togglePref = async (key: keyof NotificationPreferences, val: boolean) => {
    const next = { ...prefs, [key]: val };
    setPrefs(next);
    await updateNotificationPreferences({ [key]: val });
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.green} />}
    >
      <View style={styles.headRow}>
        <Text style={[styles.section, { color: colors.ink }]}>Expiry Alerts</Text>
        {reminders.length > 0 ? (
          <Pressable
            onPress={async () => {
              await readAllSageReminders();
              await load();
              refreshDashboard().catch(() => {});
            }}
          >
            <Text style={{ color: colors.green, fontWeight: '700', fontSize: 13 }}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

      {reminders.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="No active reminders"
          subtitle="Sage will alert you 5 days before any item expires."
        />
      ) : (
        reminders.map((r) => (
          <View key={r.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.title, { color: colors.ink }]}>{r.item_name}</Text>
            <Text style={[styles.body, { color: colors.muted }]}>{r.message}</Text>
            <Pressable
              onPress={async () => {
                await dismissSageReminder(r.id);
                await load();
              }}
              style={{ marginTop: 8 }}
            >
              <Text style={{ color: colors.green, fontWeight: '700', fontSize: 12 }}>Dismiss</Text>
            </Pressable>
          </View>
        ))
      )}

      <Text style={[styles.section, { color: colors.ink, marginTop: Spacing.lg }]}>
        Notification Preferences
      </Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
        {([
          ['expiry_reminders', '5-Day Expiry Reminders'],
          ['surplus_alerts', 'Surplus Hub Alerts'],
          ['ngo_updates', 'NGO Pickup Updates'],
          ['daily_digest', 'Daily Kitchen Digest'],
        ] as const).map(([key, label]) => (
          <View key={key} style={styles.prefRow}>
            <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '600', flex: 1 }}>{label}</Text>
            <Switch
              value={prefs[key]}
              onValueChange={(v) => togglePref(key, v)}
              trackColor={{ true: colors.green }}
            />
          </View>
        ))}
      </View>

      {ngoLogs.length > 0 ? (
        <>
          <Text style={[styles.section, { color: colors.ink, marginTop: Spacing.lg }]}>
            NGO Alert History
          </Text>
          {ngoLogs.map((n) => (
            <View key={n.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.title, { color: colors.ink }]}>
                {n.item_name} → {n.ngo_name}
              </Text>
              <Text style={[styles.body, { color: colors.muted }]}>
                {n.status} · {n.sent_at}
              </Text>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  section: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  title: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 12, marginTop: 4, lineHeight: 18 },
  prefRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
});
