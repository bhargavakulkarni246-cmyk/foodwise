import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BANGALORE_AREAS } from '../constants/config';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { getApiBaseUrl, setCustomApiBaseUrl } from '../services/apiClient';
import { updateSettings } from '../services/foodwiseService';

export default function SettingsScreen() {
  const { colors, dashboard, refreshDashboard, themeMode, setThemeMode } = useApp();
  const [householdName, setHouseholdName] = useState(dashboard?.settings?.household_name || 'My Kitchen');
  const [weeklyGoal, setWeeklyGoal] = useState(String(dashboard?.settings?.weekly_save_goal || 10));
  const [alertDays, setAlertDays] = useState(String(dashboard?.settings?.expiry_alert_days || 3));
  const [area, setArea] = useState(dashboard?.settings?.area || BANGALORE_AREAS[0]);
  const [apiUrl, setApiUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getApiBaseUrl().then(setApiUrl).catch(() => {});
  }, []);

  const handleSaveKitchen = async () => {
    setSaving(true);
    try {
      await updateSettings({
        household_name: householdName.trim() || 'My Kitchen',
        weekly_save_goal: Number(weeklyGoal) || 10,
        expiry_alert_days: Number(alertDays) || 3,
        area,
      });
      await refreshDashboard();
      Alert.alert('Saved', 'Kitchen preferences updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveServerUrl = async () => {
    await setCustomApiBaseUrl(apiUrl);
    await refreshDashboard();
    Alert.alert('Server Updated', `Connected to ${apiUrl || 'default server'}.`);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 50 }}>
      <Text style={[styles.section, { color: colors.ink }]}>Appearance</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
        <View style={styles.themeRow}>
          {(['system', 'light', 'dark'] as const).map((m) => {
            const active = themeMode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setThemeMode(m)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? colors.green : colors.bg,
                    borderColor: active ? colors.green : colors.line,
                  },
                ]}
              >
                <Text style={{ color: active ? '#fff' : colors.ink, fontWeight: '700', fontSize: 12 }}>
                  {m.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text style={[styles.section, { color: colors.ink }]}>Kitchen Preferences</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
        <Text style={[styles.label, { color: colors.muted }]}>Kitchen / Business Name</Text>
        <TextInput
          value={householdName}
          onChangeText={setHouseholdName}
          style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
        />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Weekly Goal (units)</Text>
            <TextInput
              value={weeklyGoal}
              onChangeText={setWeeklyGoal}
              keyboardType="numeric"
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.muted }]}>Alert Threshold (days)</Text>
            <TextInput
              value={alertDays}
              onChangeText={setAlertDays}
              keyboardType="numeric"
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.muted }]}>Bangalore Area</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {BANGALORE_AREAS.map((a) => {
            const active = area === a;
            return (
              <Pressable
                key={a}
                onPress={() => setArea(a)}
                style={[
                  styles.areaChip,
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

        <Pressable
          onPress={handleSaveKitchen}
          disabled={saving}
          style={[styles.btn, { backgroundColor: colors.green }]}
        >
          <Text style={styles.btnText}>{saving ? 'Saving...' : 'Save Kitchen Settings'}</Text>
        </Pressable>
      </View>

      <Text style={[styles.section, { color: colors.ink }]}>Backend Server URL</Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
        <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>
          Point to your deployed Render URL or local Flask LAN IP (e.g. http://192.168.1.5:5000).
        </Text>
        <TextInput
          value={apiUrl}
          onChangeText={setApiUrl}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
        />
        <Pressable
          onPress={handleSaveServerUrl}
          style={[styles.btn, { backgroundColor: colors.teal, marginTop: 10 }]}
        >
          <Text style={styles.btnText}>Apply Server URL</Text>
        </Pressable>
        <Pressable
          onPress={async () => {
            await setCustomApiBaseUrl(null);
            const defUrl = await getApiBaseUrl();
            setApiUrl(defUrl);
            await refreshDashboard();
            Alert.alert('Reset Complete', `Connected back to ${defUrl}.`);
          }}
          style={[styles.btn, { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, marginTop: 8 }]}
        >
          <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 13 }}>Reset to Default URL</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '800', marginBottom: 8, marginTop: 8 },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  areaChip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  btn: { borderRadius: Radius.md, paddingVertical: 13, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
