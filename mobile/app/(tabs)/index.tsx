import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_ICONS } from '../../constants/config';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { RescueRing } from '../../components/RescueRing';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState } from '../../components/EmptyState';
import {
  consumeItem,
  donateItem,
  undoActivity,
  wasteItem,
} from '../../services/foodwiseService';

export default function DashboardScreen() {
  const router = useRouter();
  const {
    colors,
    dashboard,
    isLoadingDashboard,
    dashboardError,
    refreshDashboard,
    setDashboardData,
    user,
  } = useApp();

  const [undoBanner, setUndoBanner] = useState<{ token: string; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const handleAction = async (itemId: number, type: 'consume' | 'donate' | 'waste') => {
    setBusyId(itemId);
    try {
      const res =
        type === 'consume'
          ? await consumeItem(itemId)
          : type === 'donate'
          ? await donateItem(itemId)
          : await wasteItem(itemId);
      setDashboardData(res.dashboard);
      setUndoBanner({ token: res.undo_token, text: res.message });
    } catch {
      // Errors handled via refresh or toast
    } finally {
      setBusyId(null);
    }
  };

  const handleUndo = async () => {
    if (!undoBanner) return;
    try {
      const res = await undoActivity(undoBanner.token);
      setDashboardData(res.dashboard);
      setUndoBanner(null);
    } catch {
      setUndoBanner(null);
    }
  };

  if (isLoadingDashboard && !dashboard) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.green} />
        <Text style={{ color: colors.muted, marginTop: 12 }}>Loading your kitchen...</Text>
      </View>
    );
  }

  if (dashboardError && !dashboard) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: Spacing.lg }}
      >
        <EmptyState
          isError
          title="Connection Issue"
          subtitle={dashboardError}
          actionLabel="Retry"
          onAction={refreshDashboard}
        />
        <Pressable
          style={[styles.settingsHint, { borderColor: colors.line, backgroundColor: colors.card }]}
          onPress={() => router.push('/settings')}
        >
          <Ionicons name="settings-outline" size={18} color={colors.green} />
          <Text style={{ color: colors.ink, fontWeight: '700' }}>Configure Server URL in Settings</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const urgentItems = [...(dashboard?.expired || []), ...(dashboard?.soon || [])].slice(0, 6);
  const unread = dashboard?.sage?.unread_count || 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingDashboard}
            onRefresh={refreshDashboard}
            tintColor={colors.green}
          />
        }
      >
        {/* Top Greeting & Bell */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.greeting, { color: colors.ink }]}>
              {dashboard?.settings?.household_name || user?.display_name || 'My Kitchen'}
            </Text>
            <Text style={[styles.areaText, { color: colors.muted }]}>
              📍 {dashboard?.settings?.area?.split('(')[0].trim() || 'Bangalore'} ·{' '}
              {dashboard?.total || 0} active items
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/notifications')}
            style={[styles.bellBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.ink} />
            {unread > 0 ? (
              <View style={[styles.badgeDot, { backgroundColor: colors.red }]}>
                <Text style={styles.badgeText}>{unread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Hero Rescue Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <RescueRing percent={dashboard?.rescue_rate ?? 100} />
          <View style={{ flex: 1, marginLeft: Spacing.lg }}>
            <Text style={[styles.heroTitle, { color: colors.ink }]}>Zero-Waste Score</Text>
            <Text style={[styles.heroSub, { color: colors.muted }]}>
              Weekly goal: {dashboard?.weekly_rescued || 0} /{' '}
              {dashboard?.settings?.weekly_save_goal || 10} units ({dashboard?.goal_pct || 0}%)
            </Text>
            <View style={styles.impactRow}>
              <View style={[styles.impactPill, { backgroundColor: colors.greenSoft }]}>
                <Text style={{ color: colors.greenDark, fontWeight: '800', fontSize: 12 }}>
                  ₹{dashboard?.est_rupees_saved || 0} saved
                </Text>
              </View>
              <View style={[styles.impactPill, { backgroundColor: colors.blueSoft }]}>
                <Text style={{ color: colors.blue, fontWeight: '800', fontSize: 12 }}>
                  {dashboard?.est_co2_saved || 0} kg CO₂
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick Stats Grid */}
        <View style={styles.statsGrid}>
          <Pressable
            style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}
            onPress={() => router.push('/(tabs)/inventory')}
          >
            <Text style={[styles.statNum, { color: colors.green }]}>{dashboard?.fresh_count || 0}</Text>
            <Text style={[styles.statLbl, { color: colors.muted }]}>Fresh</Text>
          </Pressable>
          <Pressable
            style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}
            onPress={() => router.push('/at-risk')}
          >
            <Text style={[styles.statNum, { color: colors.amber }]}>{dashboard?.soon_count || 0}</Text>
            <Text style={[styles.statLbl, { color: colors.muted }]}>Expiring Soon</Text>
          </Pressable>
          <Pressable
            style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.line }]}
            onPress={() => router.push('/analytics')}
          >
            <Text style={[styles.statNum, { color: colors.red }]}>{dashboard?.expired_count || 0}</Text>
            <Text style={[styles.statLbl, { color: colors.muted }]}>Expired</Text>
          </Pressable>
        </View>

        {/* Quick Shortcuts */}
        <View style={styles.shortcutRow}>
          <Pressable
            style={[styles.shortcutBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
            onPress={() => router.push('/at-risk')}
          >
            <Ionicons name="flash-outline" size={18} color={colors.amber} />
            <Text style={[styles.shortcutText, { color: colors.ink }]}>At-Risk & Recipes</Text>
          </Pressable>
          <Pressable
            style={[styles.shortcutBtn, { backgroundColor: colors.card, borderColor: colors.line }]}
            onPress={() => router.push('/analytics')}
          >
            <Ionicons name="bar-chart-outline" size={18} color={colors.teal} />
            <Text style={[styles.shortcutText, { color: colors.ink }]}>Waste Analytics</Text>
          </Pressable>
        </View>

        {/* Insights */}
        {dashboard?.insights?.length ? (() => {
          const ins = dashboard.insights[0];
          const isObj = typeof ins === 'object' && ins !== null;
          const badge = isObj ? ins.badge : undefined;
          const title = isObj ? ins.title : 'Smart Kitchen Insight';
          const body = isObj ? ins.body : String(ins);
          return (
            <View style={[styles.insightCard, { backgroundColor: colors.greenSoft, borderColor: colors.line }]}>
              <Text style={[styles.insightHead, { color: colors.greenDark }]}>
                ✦ {badge ? `${badge} · ` : ''}{title}
              </Text>
              <Text style={{ color: colors.ink, fontSize: 13, lineHeight: 19 }}>
                {body}
              </Text>
            </View>
          );
        })() : null}

        {/* Priority Queue */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Priority Rescue Queue</Text>
          <Pressable onPress={() => router.push('/(tabs)/inventory')}>
            <Text style={{ color: colors.green, fontWeight: '700', fontSize: 13 }}>View All</Text>
          </Pressable>
        </View>

        {urgentItems.length === 0 ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title="All caught up!"
            subtitle="No items are expiring soon. Add groceries in Inventory to track them."
            actionLabel="Open Inventory"
            onAction={() => router.push('/(tabs)/inventory')}
          />
        ) : (
          urgentItems.map((item) => {
            const busy = busyId === item.id;
            return (
              <View
                key={item.id}
                style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.line }]}
              >
                <View style={styles.itemTop}>
                  <Text style={styles.emoji}>{item.icon || CATEGORY_ICONS[item.category] || '🧺'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.ink }]}>{item.name}</Text>
                    <Text style={[styles.itemMeta, { color: colors.muted }]}>
                      {item.quantity} {item.unit} · {item.category} · Use before {item.expiry_date}
                    </Text>
                  </View>
                  <StatusBadge daysLeft={item.days_left} status={item.status} />
                </View>

                <View style={styles.actionRow}>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleAction(item.id, 'consume')}
                    style={[styles.actBtn, { backgroundColor: colors.greenSoft }]}
                  >
                    <Text style={{ color: colors.greenDark, fontWeight: '700', fontSize: 12 }}>✓ Use</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleAction(item.id, 'donate')}
                    style={[styles.actBtn, { backgroundColor: colors.blueSoft }]}
                  >
                    <Text style={{ color: colors.blue, fontWeight: '700', fontSize: 12 }}>♡ Donate</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleAction(item.id, 'waste')}
                    style={[styles.actBtn, { backgroundColor: colors.redSoft }]}
                  >
                    <Text style={{ color: colors.red, fontWeight: '700', fontSize: 12 }}>✕ Waste</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {undoBanner ? (
        <View style={[styles.undoBar, { backgroundColor: colors.obsidian }]}>
          <Text style={styles.undoText} numberOfLines={1}>
            {undoBanner.text}
          </Text>
          <Pressable onPress={handleUndo}>
            <Text style={[styles.undoBtn, { color: colors.mintGlow }]}>UNDO</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: Spacing.lg, paddingBottom: 80 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.lg },
  greeting: { fontSize: 22, fontWeight: '800' },
  areaText: { fontSize: 13, marginTop: 2 },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  heroTitle: { fontSize: 16, fontWeight: '800' },
  heroSub: { fontSize: 12, marginTop: 3, marginBottom: 10 },
  impactRow: { flexDirection: 'row', gap: 8 },
  impactPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill },
  statsGrid: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statNum: { fontSize: 22, fontWeight: '800' },
  statLbl: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  shortcutRow: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  shortcutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  shortcutText: { fontSize: 13, fontWeight: '700' },
  insightCard: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  insightHead: { fontSize: 12, fontWeight: '800', marginBottom: 4 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  itemCard: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emoji: { fontSize: 24 },
  itemName: { fontSize: 15, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: Spacing.md },
  actBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  undoBar: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    bottom: Spacing.lg,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  undoText: { color: '#fff', fontSize: 13, fontWeight: '600', flex: 1, marginRight: 12 },
  undoBtn: { fontSize: 13, fontWeight: '800' },
  settingsHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
});
