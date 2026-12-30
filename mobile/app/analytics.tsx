import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { AnalyticsPayload } from '../types/api';
import { getAnalytics } from '../services/foodwiseService';
import { EmptyState } from '../components/EmptyState';

export default function AnalyticsScreen() {
  const { colors } = useApp();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getAnalytics());
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.green} />}
    >
      {data ? (
        <>
          <View style={styles.grid}>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.num, { color: colors.green }]}>{data.rescue_pct}%</Text>
              <Text style={[styles.lbl, { color: colors.muted }]}>Rescue Rate</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.num, { color: colors.teal }]}>{data.rescued_total}</Text>
              <Text style={[styles.lbl, { color: colors.muted }]}>Units Rescued</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
              <Text style={[styles.num, { color: colors.red }]}>{data.waste_total}</Text>
              <Text style={[styles.lbl, { color: colors.muted }]}>Units Wasted</Text>
            </View>
          </View>

          <Text style={[styles.section, { color: colors.ink }]}>Waste by Category</Text>
          {data.waste_by_category.length === 0 ? (
            <EmptyState
              icon="trophy-outline"
              title="Zero waste logged"
              subtitle="Great job! No wasted items recorded."
            />
          ) : (
            data.waste_by_category.map((w) => (
              <View key={w.category} style={[styles.rowCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
                <Text style={{ color: colors.ink, fontWeight: '700' }}>{w.category}</Text>
                <Text style={{ color: colors.red, fontWeight: '800' }}>{w.total} units</Text>
              </View>
            ))
          )}

          {data.logs.length > 0 ? (
            <>
              <Text style={[styles.section, { color: colors.ink, marginTop: Spacing.lg }]}>Recent Waste Log</Text>
              {data.logs.slice(0, 10).map((l) => (
                <View key={l.id} style={[styles.rowCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
                  <View>
                    <Text style={{ color: colors.ink, fontWeight: '700' }}>{l.item_name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {l.reason} · {l.logged_date}
                    </Text>
                  </View>
                  <Text style={{ color: colors.muted, fontWeight: '700' }}>
                    {l.quantity} {l.unit}
                  </Text>
                </View>
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 10, marginBottom: Spacing.lg },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  num: { fontSize: 22, fontWeight: '800' },
  lbl: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  section: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
});
