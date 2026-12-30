import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_ICONS, FOOD_CATEGORIES } from '../../constants/config';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { useVoice } from '../../hooks/useVoiceContext';
import { FoodItem } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState } from '../../components/EmptyState';
import { ItemActionModal } from '../../components/ItemActionModal';
import {
  adjustItemQuantity,
  consumeItem,
  createItem,
  deleteItem,
  donateItem,
  publishItemToSurplus,
  updateItem,
} from '../../services/foodwiseService';

export default function InventoryScreen() {
  const { colors, dashboard, isLoadingDashboard, refreshDashboard, setDashboardData } = useApp();
  const { inventoryFilterReq } = useVoice();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Expiring Soon' | 'Expired' | 'Fresh'>('All');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<FoodItem | null>(null);

  useEffect(() => {
    if (!inventoryFilterReq) return;
    if (inventoryFilterReq.query !== undefined) setQuery(inventoryFilterReq.query);
    if (inventoryFilterReq.category !== undefined) setCategory(inventoryFilterReq.category);
    if (inventoryFilterReq.status !== undefined) setStatusFilter(inventoryFilterReq.status);
  }, [inventoryFilterReq]);

  const items = useMemo(() => {
    const raw = dashboard?.items || [];
    return raw.filter((item) => {
      if (query.trim() && !item.name.toLowerCase().includes(query.trim().toLowerCase())) {
        return false;
      }
      if (category !== 'All' && item.category !== category) {
        return false;
      }
      if (
        statusFilter !== 'All' &&
        item.status.toLowerCase() !== statusFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [dashboard?.items, query, category, statusFilter]);

  const handleStep = async (item: FoodItem, delta: number) => {
    try {
      const res = await adjustItemQuantity(item.id, delta);
      if (res.dashboard) setDashboardData(res.dashboard);
    } catch {
      // ignore
    }
  };

  const handleSaveModal = async (payload: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string;
    use_before_time: string;
    notes: string;
  }) => {
    if (editingItem) {
      const res = await updateItem(editingItem.id, payload);
      setDashboardData(res.dashboard);
    } else {
      const res = await createItem(payload);
      setDashboardData(res.dashboard);
    }
  };

  const confirmDelete = (item: FoodItem) => {
    Alert.alert('Delete Item', `Remove ${item.name} from your inventory?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const res = await deleteItem(item.id);
          setDashboardData(res.dashboard);
        },
      },
    ]);
  };

  const handlePublishSurplus = async (item: FoodItem) => {
    try {
      const res = await publishItemToSurplus(item.id);
      Alert.alert('Published to Surplus Hub', res.message);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not publish item.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.searchWrap, { backgroundColor: colors.card, borderBottomColor: colors.line }]}>
        <View style={[styles.searchBox, { backgroundColor: colors.bg, borderColor: colors.line }]}>
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search groceries, dairy, meals..."
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {(['All', 'Expiring Soon', 'Expired', 'Fresh'] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <Pressable
                key={st}
                onPress={() => setStatusFilter(st)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.green : colors.bg,
                    borderColor: active ? colors.green : colors.line,
                  },
                ]}
              >
                <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '700' }}>
                  {st}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          {['All', ...FOOD_CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.teal : colors.bg,
                    borderColor: active ? colors.teal : colors.line,
                  },
                ]}
              >
                <Text style={{ color: active ? '#fff' : colors.muted, fontSize: 12, fontWeight: '600' }}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={isLoadingDashboard}
            onRefresh={refreshDashboard}
            tintColor={colors.green}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="basket-outline"
            title="No matching items"
            subtitle="Tap the + button below to add food items and track expiry dates."
            actionLabel="Add First Item"
            onAction={() => {
              setEditingItem(null);
              setModalVisible(true);
            }}
          />
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <View style={styles.topRow}>
              <Text style={styles.emoji}>{item.icon || CATEGORY_ICONS[item.category] || '🧺'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.ink }]}>{item.name}</Text>
                <Text style={[styles.meta, { color: colors.muted }]}>
                  {item.category} · Exp {item.expiry_date} ({item.use_before_time})
                </Text>
              </View>
              <StatusBadge daysLeft={item.days_left} status={item.status} />
            </View>

            {item.notes ? (
              <Text style={[styles.notes, { color: colors.muted }]}>{item.notes}</Text>
            ) : null}

            <View style={styles.controlsRow}>
              <View style={[styles.stepper, { backgroundColor: colors.bg, borderColor: colors.line }]}>
                <Pressable onPress={() => handleStep(item, -0.5)} style={styles.stepBtn}>
                  <Text style={[styles.stepTxt, { color: colors.ink }]}>−</Text>
                </Pressable>
                <Text style={[styles.qtyTxt, { color: colors.ink }]}>
                  {item.quantity} {item.unit}
                </Text>
                <Pressable onPress={() => handleStep(item, 0.5)} style={styles.stepBtn}>
                  <Text style={[styles.stepTxt, { color: colors.ink }]}>+</Text>
                </Pressable>
              </View>

              <View style={styles.miniActions}>
                <Pressable
                  onPress={async () => {
                    const res = await consumeItem(item.id);
                    setDashboardData(res.dashboard);
                  }}
                  style={[styles.miniBtn, { backgroundColor: colors.greenSoft }]}
                >
                  <Text style={{ color: colors.greenDark, fontWeight: '700', fontSize: 12 }}>Use</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    const res = await donateItem(item.id);
                    setDashboardData(res.dashboard);
                  }}
                  style={[styles.miniBtn, { backgroundColor: colors.blueSoft }]}
                >
                  <Text style={{ color: colors.blue, fontWeight: '700', fontSize: 12 }}>Donate</Text>
                </Pressable>
                <Pressable
                  onPress={() => handlePublishSurplus(item)}
                  style={[styles.iconMini, { borderColor: colors.line }]}
                >
                  <Ionicons name="storefront-outline" size={16} color={colors.teal} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingItem(item);
                    setModalVisible(true);
                  }}
                  style={[styles.iconMini, { borderColor: colors.line }]}
                >
                  <Ionicons name="create-outline" size={16} color={colors.ink} />
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(item)}
                  style={[styles.iconMini, { borderColor: colors.line }]}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.red} />
                </Pressable>
              </View>
            </View>
          </View>
        )}
      />

      <Pressable
        style={[styles.fab, { backgroundColor: colors.green }]}
        onPress={() => {
          setEditingItem(null);
          setModalVisible(true);
        }}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>

      <ItemActionModal
        visible={modalVisible}
        editingItem={editingItem}
        onClose={() => setModalVisible(false)}
        onSubmit={handleSaveModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { padding: Spacing.md, borderBottomWidth: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emoji: { fontSize: 24 },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12, marginTop: 2 },
  notes: { fontSize: 12, marginTop: 6, fontStyle: 'italic' },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.sm,
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 5 },
  stepTxt: { fontSize: 16, fontWeight: '700' },
  qtyTxt: { fontSize: 12, fontWeight: '700', paddingHorizontal: 6 },
  miniActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm },
  iconMini: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: 6,
  },
  fab: {
    position: 'absolute',
    right: Spacing.xl,
    bottom: Spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
