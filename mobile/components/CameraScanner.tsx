import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { FOOD_CATEGORIES, FOOD_UNITS } from '../constants/config';
import { Radius, Spacing } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';
import { useVoice } from '../hooks/useVoiceContext';
import { createItem } from '../services/foodwiseService';
import { ScannedFoodItem, scanFoodImage } from '../services/visionService';

function defaultExpiry(days = 4) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

const QUICK_ITEMS: ScannedFoodItem[] = [
  { name: 'Fresh Milk', category: 'Dairy', quantity: 1, unit: 'litre', expiry_date: defaultExpiry(3) },
  { name: 'Tomatoes', category: 'Vegetables', quantity: 6, unit: 'pcs', expiry_date: defaultExpiry(5) },
  { name: 'Spinach', category: 'Vegetables', quantity: 1, unit: 'bunch', expiry_date: defaultExpiry(2) },
  { name: 'Apples', category: 'Fruits', quantity: 4, unit: 'pcs', expiry_date: defaultExpiry(7) },
  { name: 'Bread', category: 'Bakery', quantity: 1, unit: 'pack', expiry_date: defaultExpiry(3) },
  { name: 'Paneer', category: 'Dairy', quantity: 200, unit: 'g', expiry_date: defaultExpiry(3) },
  { name: 'Curd', category: 'Dairy', quantity: 1, unit: 'pack', expiry_date: defaultExpiry(4) },
  { name: 'Bananas', category: 'Fruits', quantity: 6, unit: 'pcs', expiry_date: defaultExpiry(3) },
];

export function CameraScanner() {
  const router = useRouter();
  const { colors, setDashboardData } = useApp();
  const { isCameraOpen, openCamera, closeCamera, requestInventoryFilter } = useVoice();

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detectedItems, setDetectedItems] = useState<ScannedFoodItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number[]>([]);

  // Quick-add / editable single item form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Vegetables');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<string>('pcs');
  const [expiryDate, setExpiryDate] = useState(defaultExpiry(4));

  const reset = useCallback(() => {
    setPhotoUri(null);
    setScanning(false);
    setNotice(null);
    setError(null);
    setDetectedItems([]);
    setSelectedIdx([]);
    setName('');
    setCategory('Vegetables');
    setQuantity('1');
    setUnit('pcs');
    setExpiryDate(defaultExpiry(4));
  }, []);

  const handleClose = useCallback(() => {
    reset();
    closeCamera();
  }, [reset, closeCamera]);

  const analyzePhoto = useCallback(async (uri: string, base64Data?: string | null) => {
    setPhotoUri(uri);
    setScanning(true);
    setError(null);
    setNotice(null);
    setDetectedItems([]);
    setSelectedIdx([]);
    try {
      const res = await scanFoodImage(uri, base64Data);
      if (res.vision_configured && res.items.length > 0) {
        setDetectedItems(res.items);
        setSelectedIdx(res.items.map((_, i) => i));
        setNotice(`Detected ${res.items.length} item(s) via ${res.provider || 'Vision AI'}. Confirm to add to Inventory.`);
      } else if (!res.vision_configured) {
        setNotice(
          res.message ||
            'Auto-recognition API key not set on Flask yet (GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY). Enter or tap the item below to add it with your photo!'
        );
      } else {
        setNotice('No food items clearly detected. Try another photo or enter details below.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not analyze image.');
    } finally {
      setScanning(false);
    }
  }, []);

  const captureWithCamera = useCallback(async () => {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('Camera permission denied. Enable Camera access in Settings or choose from Gallery.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      await analyzePhoto(result.assets[0].uri, result.assets[0].base64);
    }
  }, [analyzePhoto]);

  const pickFromGallery = useCallback(async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Gallery permission denied.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      await analyzePhoto(result.assets[0].uri, result.assets[0].base64);
    }
  }, [analyzePhoto]);

  const saveDetectedItems = useCallback(async () => {
    const chosen = detectedItems.filter((_, i) => selectedIdx.includes(i));
    if (chosen.length === 0) {
      Alert.alert('Select Items', 'Please select at least one detected item to add.');
      return;
    }
    setSaving(true);
    try {
      let lastDash = null;
      for (const item of chosen) {
        const res = await createItem({
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          expiry_date: item.expiry_date,
          notes: item.notes || 'Added via camera scan',
        });
        lastDash = res.dashboard;
      }
      if (lastDash) setDashboardData(lastDash);
      requestInventoryFilter({ query: '', category: 'All', status: 'All' });
      handleClose();
      router.navigate('/(tabs)/inventory');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save items.');
    } finally {
      setSaving(false);
    }
  }, [detectedItems, selectedIdx, setDashboardData, requestInventoryFilter, handleClose, router]);

  const saveManualItem = useCallback(async () => {
    const qty = Number(quantity);
    if (!name.trim()) {
      setError('Please enter or tap an item name.');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await createItem({
        name: name.trim(),
        category,
        quantity: qty,
        unit,
        expiry_date: /^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim()) ? expiryDate.trim() : defaultExpiry(4),
        notes: photoUri ? 'Added via FoodWise Camera' : '',
      });
      setDashboardData(res.dashboard);
      requestInventoryFilter({ query: '', category: 'All', status: 'All' });
      handleClose();
      router.navigate('/(tabs)/inventory');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item.');
    } finally {
      setSaving(false);
    }
  }, [name, category, quantity, unit, expiryDate, photoUri, setDashboardData, requestInventoryFilter, handleClose, router]);

  const toggleIdx = (idx: number) => {
    setSelectedIdx((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  return (
    <>
      {/* Global Floating Camera Button */}
      <Pressable
        onPress={openCamera}
        accessibilityLabel="Scan food photo to add to inventory"
        style={[
          styles.fab,
          { backgroundColor: colors.teal, borderColor: '#ffffff' },
        ]}
      >
        <Ionicons name="camera" size={23} color="#ffffff" />
      </Pressable>

      <Modal visible={isCameraOpen} animationType="slide" transparent onRequestClose={handleClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <View style={[styles.header, { borderBottomColor: colors.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.ink }]}>Snap to Inventory</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  Take a photo of food or groceries to add directly
                </Text>
              </View>
              <Pressable onPress={handleClose} style={{ padding: 6 }}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 28 }}>
              {error ? (
                <View style={[styles.box, { backgroundColor: colors.redSoft }]}>
                  <Text style={{ color: colors.red, fontSize: 12.5 }}>{error}</Text>
                </View>
              ) : null}

              {notice ? (
                <View style={[styles.box, { backgroundColor: colors.greenSoft }]}>
                  <Text style={{ color: colors.greenDark, fontSize: 12.5, lineHeight: 18 }}>{notice}</Text>
                </View>
              ) : null}

              {/* Capture Buttons */}
              <View style={styles.captureRow}>
                <Pressable
                  onPress={captureWithCamera}
                  style={[styles.captureBtn, { backgroundColor: colors.green }]}
                >
                  <Ionicons name="camera" size={22} color="#fff" />
                  <Text style={styles.captureText}>Take Photo</Text>
                </Pressable>
                <Pressable
                  onPress={pickFromGallery}
                  style={[styles.captureBtn, { backgroundColor: colors.teal }]}
                >
                  <Ionicons name="images" size={22} color="#fff" />
                  <Text style={styles.captureText}>Gallery</Text>
                </Pressable>
              </View>

              {/* Photo Preview */}
              {photoUri ? (
                <View style={[styles.previewWrap, { borderColor: colors.line }]}>
                  <Image source={{ uri: photoUri }} style={styles.preview} resizeMode="cover" />
                  {scanning ? (
                    <View style={styles.scanOverlay}>
                      <ActivityIndicator size="large" color="#fff" />
                      <Text style={{ color: '#fff', fontWeight: '700', marginTop: 8 }}>
                        Identifying food item…
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* AI Detected Items List */}
              {detectedItems.length > 0 ? (
                <View style={{ marginTop: Spacing.md }}>
                  <Text style={[styles.section, { color: colors.ink }]}>Detected Items</Text>
                  {detectedItems.map((it, idx) => {
                    const checked = selectedIdx.includes(idx);
                    return (
                      <Pressable
                        key={`${it.name}-${idx}`}
                        onPress={() => toggleIdx(idx)}
                        style={[
                          styles.detCard,
                          {
                            backgroundColor: checked ? colors.greenSoft : colors.bg,
                            borderColor: checked ? colors.green : colors.line,
                          },
                        ]}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={checked ? colors.green : colors.muted}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14 }}>
                            {it.name}
                          </Text>
                          <Text style={{ color: colors.muted, fontSize: 12 }}>
                            {it.quantity} {it.unit} · {it.category} · Exp {it.expiry_date}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={saveDetectedItems}
                    disabled={saving}
                    style={[styles.primaryBtn, { backgroundColor: colors.green }]}
                  >
                    {saving ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryText}>
                        Add {selectedIdx.length} Selected to Inventory
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : (
                <View style={{ marginTop: Spacing.md }}>
                  <Text style={[styles.section, { color: colors.ink }]}>
                    {photoUri ? 'Confirm Item Details' : 'Or Quick-Add Item'}
                  </Text>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {QUICK_ITEMS.map((qi) => (
                      <Pressable
                        key={qi.name}
                        onPress={() => {
                          setName(qi.name);
                          setCategory(qi.category);
                          setQuantity(String(qi.quantity));
                          setUnit(qi.unit);
                          setExpiryDate(qi.expiry_date);
                        }}
                        style={[styles.chip, { backgroundColor: colors.bg, borderColor: colors.line }]}
                      >
                        <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '600' }}>
                          {qi.name}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Item name (e.g., Fresh Milk, Tomatoes)"
                    placeholderTextColor={colors.muted}
                    style={[styles.input, { color: colors.ink, backgroundColor: colors.bg, borderColor: colors.line }]}
                  />

                  <View style={styles.row}>
                    <TextInput
                      value={quantity}
                      onChangeText={setQuantity}
                      keyboardType="decimal-pad"
                      placeholder="Qty"
                      placeholderTextColor={colors.muted}
                      style={[styles.input, { flex: 0.6, color: colors.ink, backgroundColor: colors.bg, borderColor: colors.line }]}
                    />
                    <TextInput
                      value={expiryDate}
                      onChangeText={setExpiryDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.muted}
                      style={[styles.input, { flex: 1.4, color: colors.ink, backgroundColor: colors.bg, borderColor: colors.line }]}
                    />
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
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

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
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

                  <Pressable
                    onPress={saveManualItem}
                    disabled={saving}
                    style={[styles.primaryBtn, { backgroundColor: colors.green }]}
                  >
                    {saving ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryText}>Add to Inventory</Text>
                    )}
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 202,
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 24,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 999,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 15, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2 },
  box: { padding: 10, borderRadius: Radius.sm, marginBottom: Spacing.md },
  captureRow: { flexDirection: 'row', gap: 10 },
  captureBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radius.md,
  },
  captureText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  previewWrap: {
    marginTop: Spacing.md,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    height: 180,
  },
  preview: { width: '100%', height: '100%' },
  scanOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11,28,23,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  detCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    marginTop: Spacing.md,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
