import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';
import { useVoice } from '../../hooks/useVoiceContext';
import { DonationRecord, NgoPartner, SurplusListing } from '../../types/api';
import { EmptyState } from '../../components/EmptyState';
import {
  claimSurplusListing,
  getDonations,
  getSurplusListings,
  rescueSurplusListing,
  updateDonationStatus,
} from '../../services/foodwiseService';

export default function SurplusAndNgosScreen() {
  const { colors } = useApp();
  const { surplusTabReq } = useVoice();
  const [tab, setTab] = useState<'surplus' | 'ngos' | 'donations'>('surplus');

  useEffect(() => {
    if (surplusTabReq?.tab) {
      setTab(surplusTabReq.tab);
    }
  }, [surplusTabReq]);
  const [listings, setListings] = useState<SurplusListing[]>([]);
  const [ngos, setNgos] = useState<NgoPartner[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [surplusRes, donRes] = await Promise.all([getSurplusListings(), getDonations()]);
      setListings(surplusRes);
      setNgos(donRes.ngos);
      setDonations(donRes.donations);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleClaim = async (id: number) => {
    try {
      const res = await claimSurplusListing(id);
      Alert.alert('Claimed', res.message);
      await loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to claim.');
    }
  };

  const handleRescue = async (id: number) => {
    try {
      const res = await rescueSurplusListing(id);
      Alert.alert('Rescued!', res.message);
      await loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to rescue.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.segmentWrap, { backgroundColor: colors.card, borderBottomColor: colors.line }]}>
        {([
          ['surplus', 'Surplus Hub'],
          ['ngos', 'Bangalore NGOs'],
          ['donations', 'My Donations'],
        ] as const).map(([key, label]) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              style={[
                styles.segBtn,
                { backgroundColor: active ? colors.green : colors.bg },
              ]}
            >
              <Text style={{ color: active ? '#fff' : colors.ink, fontSize: 12, fontWeight: '700' }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: Spacing.lg, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor={colors.green} />}
      >
        {tab === 'surplus' ? (
          listings.length === 0 ? (
            <EmptyState
              icon="storefront-outline"
              title="No surplus listings"
              subtitle="Check back soon for restaurant and mart surplus pickups."
            />
          ) : (
            listings.map((item) => (
              <View
                key={item.id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.title, { color: colors.ink, flex: 1 }]}>
                    {item.business_name}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: colors.greenSoft }]}>
                    <Text style={{ color: colors.greenDark, fontSize: 11, fontWeight: '700' }}>
                      {item.status}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  {item.business_type} · {item.area}
                  {item.distance_km !== undefined ? ` · ${item.distance_km} km` : ''}
                </Text>
                <Text style={[styles.itemLine, { color: colors.ink }]}>
                  {item.item_name} — {item.quantity} {item.unit}
                </Text>
                <Text style={[styles.meta, { color: colors.muted }]}>
                  Use before {item.use_before_date} {item.use_before_time}
                  {item.matched_ngo ? ` · NGO: ${item.matched_ngo}` : ''}
                </Text>

                {item.status !== 'Rescued' ? (
                  <View style={styles.btnRow}>
                    {item.status === 'Available' ? (
                      <Pressable
                        onPress={() => handleClaim(item.id)}
                        style={[styles.actBtn, { backgroundColor: colors.blueSoft }]}
                      >
                        <Text style={{ color: colors.blue, fontWeight: '700', fontSize: 12 }}>
                          Claim Pickup
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => handleRescue(item.id)}
                      style={[styles.actBtn, { backgroundColor: colors.greenSoft }]}
                    >
                      <Text style={{ color: colors.greenDark, fontWeight: '700', fontSize: 12 }}>
                        ✓ Mark Rescued
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))
          )
        ) : null}

        {tab === 'ngos' ? (
          ngos.map((ngo) => (
            <View
              key={ngo.id}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { color: colors.ink, flex: 1 }]}>{ngo.name}</Text>
                {ngo.distance_km !== undefined ? (
                  <View style={[styles.pill, { backgroundColor: colors.blueSoft }]}>
                    <Text style={{ color: colors.blue, fontSize: 11, fontWeight: '700' }}>
                      {ngo.distance_km} km
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.sub, { color: colors.muted }]}>
                📍 {ngo.area} · {ngo.pickup_hours}
              </Text>
              <Text style={[styles.meta, { color: colors.ink }]}>Accepts: {ngo.accepted_types}</Text>
              <Text style={[styles.meta, { color: colors.muted }]}>
                {ngo.phone} · {ngo.email}
              </Text>
            </View>
          ))
        ) : null}

        {tab === 'donations' ? (
          donations.length === 0 ? (
            <EmptyState
              icon="heart-outline"
              title="No donations yet"
              subtitle="Use the Donate button on any inventory item to list surplus food."
            />
          ) : (
            donations.map((don) => (
              <View
                key={don.id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.title, { color: colors.ink }]}>{don.item_name}</Text>
                  <View style={[styles.pill, { backgroundColor: colors.greenSoft }]}>
                    <Text style={{ color: colors.greenDark, fontSize: 11, fontWeight: '700' }}>
                      {don.status}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.meta, { color: colors.muted }]}>
                  {don.quantity} {don.unit} · {don.recipient || 'Community Pickup'} · {don.donation_date}
                </Text>
                {don.status !== 'Donated' ? (
                  <Pressable
                    onPress={async () => {
                      await updateDonationStatus(don.id, 'Donated');
                      await loadData();
                    }}
                    style={[styles.actBtn, { backgroundColor: colors.greenSoft, marginTop: 10 }]}
                  >
                    <Text style={{ color: colors.greenDark, fontWeight: '700', fontSize: 12 }}>
                      ✓ Mark Donated
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  segmentWrap: { flexDirection: 'row', padding: Spacing.md, gap: 8, borderBottomWidth: 1 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: Radius.pill, alignItems: 'center' },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12, marginTop: 2 },
  itemLine: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  meta: { fontSize: 12, marginTop: 4 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.pill },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: Spacing.md },
  actBtn: { flex: 1, paddingVertical: 9, borderRadius: Radius.sm, alignItems: 'center' },
});
