import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { SmartRecipe } from '../types/api';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { getSmartRecipes, notifyNgoForItem } from '../services/foodwiseService';

export default function AtRiskScreen() {
  const { colors, dashboard, refreshDashboard } = useApp();
  const [recipes, setRecipes] = useState<SmartRecipe[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getSmartRecipes();
      setRecipes(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const risky = (dashboard?.items || []).filter((i) => i.days_left >= 0 && i.days_left <= 5);

  const handleNotifyNgo = async (itemId: number) => {
    try {
      const res = await notifyNgoForItem(itemId);
      Alert.alert(
        `NGO Alert: ${res.ngo_name}`,
        `Status: ${res.status}\n\n${res.drafted_message}`
      );
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to alert NGO.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            load();
            refreshDashboard();
          }}
          tintColor={colors.green}
        />
      }
    >
      <Text style={[styles.section, { color: colors.ink }]}>At-Risk Items (Next 5 Days)</Text>
      {risky.length === 0 ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title="No at-risk items"
          subtitle="Nothing in your kitchen expires in the next 5 days."
        />
      ) : (
        risky.map((item) => (
          <View key={item.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: colors.ink }]}>{item.name}</Text>
              <StatusBadge daysLeft={item.days_left} status={item.status} />
            </View>
            <Text style={[styles.meta, { color: colors.muted }]}>
              {item.quantity} {item.unit} · Use before {item.expiry_date}
            </Text>
            <Pressable
              onPress={() => handleNotifyNgo(item.id)}
              style={[styles.ngoBtn, { backgroundColor: colors.blueSoft }]}
            >
              <Text style={{ color: colors.blue, fontWeight: '700', fontSize: 12 }}>
                Alert Nearest NGO for Pickup
              </Text>
            </Pressable>
          </View>
        ))
      )}

      <Text style={[styles.section, { color: colors.ink, marginTop: Spacing.lg }]}>
        Smart Rescue Recipes
      </Text>
      {recipes.map((r, idx) => {
        const matchedText =
          r.matched_summary ||
          (Array.isArray(r.matched_items)
            ? r.matched_items
                .map((m) => (typeof m === 'string' ? m : m.name))
                .filter(Boolean)
                .join(', ')
            : '');
        const stepsList = Array.isArray(r.steps)
          ? r.steps
          : r.steps
          ? [r.steps]
          : r.description
          ? [r.description]
          : [];
        return (
          <View key={idx} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.title, { color: colors.ink }]}>{r.title}</Text>
            {r.prep_mins ? (
              <Text style={[styles.meta, { color: colors.muted }]}>
                {r.prep_mins} min{r.meal_type ? ` · ${r.meal_type}` : ''}
                {r.dietary ? ` · ${r.dietary}` : ''}
              </Text>
            ) : null}
            {matchedText ? (
              <Text style={[styles.meta, { color: colors.green, fontWeight: '600' }]}>
                Uses: {matchedText}
              </Text>
            ) : null}
            {stepsList.map((step, sIdx) => (
              <Text key={sIdx} style={[styles.meta, { color: colors.muted, lineHeight: 18 }]}>
                • {step}
              </Text>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12, marginTop: 4 },
  ngoBtn: { marginTop: 10, paddingVertical: 9, borderRadius: Radius.sm, alignItems: 'center' },
});
