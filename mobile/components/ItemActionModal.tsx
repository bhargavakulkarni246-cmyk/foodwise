import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { FOOD_CATEGORIES, FOOD_UNITS } from '../constants/config';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { FoodItem } from '../types/api';

interface ItemActionModalProps {
  visible: boolean;
  editingItem?: FoodItem | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string;
    use_before_time: string;
    notes: string;
  }) => Promise<void>;
}

function defaultExpiryIso(days = 3) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ItemActionModal({
  visible,
  editingItem,
  onClose,
  onSubmit,
}: ItemActionModalProps) {
  const { colors } = useApp();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Vegetables');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<string>('pcs');
  const [expiryDate, setExpiryDate] = useState(defaultExpiryIso(3));
  const [useBeforeTime, setUseBeforeTime] = useState('20:00');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setQuantity(String(editingItem.quantity));
      setUnit(editingItem.unit);
      setExpiryDate(editingItem.expiry_date);
      setUseBeforeTime(editingItem.use_before_time || '20:00');
      setNotes(editingItem.notes || '');
    } else {
      setName('');
      setCategory('Vegetables');
      setQuantity('1');
      setUnit('pcs');
      setExpiryDate(defaultExpiryIso(3));
      setUseBeforeTime('20:00');
      setNotes('');
    }
    setError(null);
  }, [editingItem, visible]);

  const handleSave = async () => {
    const qty = Number(quantity);
    if (!name.trim()) {
      setError('Please enter an item name.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim())) {
      setError('Expiry date must be YYYY-MM-DD.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        category,
        quantity: qty,
        unit,
        expiry_date: expiryDate.trim(),
        use_before_time: useBeforeTime.trim() || '20:00',
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>
              {editingItem ? 'Edit Item' : 'Add Kitchen Item'}
            </Text>
            <Pressable onPress={onClose}>
              <Text style={[styles.close, { color: colors.muted }]}>Cancel</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {error ? (
              <View style={[styles.errBox, { backgroundColor: colors.redSoft }]}>
                <Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.muted }]}>Item Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g., Fresh Spinach, Milk, Paneer"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.label, { color: colors.muted }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
              {FOOD_CATEGORIES.map((c) => {
                const active = category === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(c)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.green : colors.bg,
                        borderColor: active ? colors.green : colors.line,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '600' }}>
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Quantity</Text>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="decimal-pad"
                  style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
                />
              </View>
              <View style={{ flex: 1.4 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Unit</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {FOOD_UNITS.map((u) => {
                    const active = unit === u;
                    return (
                      <Pressable
                        key={u}
                        onPress={() => setUnit(u)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.teal : colors.bg,
                            borderColor: active ? colors.teal : colors.line,
                          },
                        ]}
                      >
                        <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '600' }}>
                          {u}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            <View style={styles.row}>
              <View style={{ flex: 1.2, marginRight: 8 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Expiry Date (YYYY-MM-DD)</Text>
                <TextInput
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholder="2026-12-31"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
                />
              </View>
              <View style={{ flex: 0.8 }}>
                <Text style={[styles.label, { color: colors.muted }]}>Use Before</Text>
                <TextInput
                  value={useBeforeTime}
                  onChangeText={setUseBeforeTime}
                  placeholder="20:00"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.muted }]}>Notes / Storage Tip</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional storage or meal note"
              placeholderTextColor={colors.muted}
              style={[styles.input, { color: colors.ink, borderColor: colors.line, backgroundColor: colors.bg }]}
            />

            <Pressable
              style={[styles.saveBtn, { backgroundColor: colors.green, opacity: saving ? 0.7 : 1 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveText}>{editingItem ? 'Save Changes' : 'Add to Inventory'}</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 28, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: Spacing.xl,
    maxHeight: '88%',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  close: {
    fontSize: 15,
    fontWeight: '600',
  },
  errBox: {
    padding: Spacing.md,
    borderRadius: Radius.sm,
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  chipsRow: {
    marginBottom: 4,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  saveBtn: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.lg,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 15,
  },
});
