import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Radius, Spacing } from '../../constants/theme';
import { useApp } from '../../hooks/useAppContext';

const SLIDES = [
  {
    icon: 'leaf' as const,
    title: 'Zero-Waste Kitchen OS',
    desc: 'Track groceries, use-before deadlines, and rescue food before it spoils — synced live with your FoodWise web account.',
  },
  {
    icon: 'sparkles' as const,
    title: 'Meet Sage, Your AI Guide',
    desc: 'Get proactive 5-day expiry reminders, smart leftover recipes, and instant storage guidance.',
  },
  {
    icon: 'heart' as const,
    title: 'Surplus Hub & 16+ NGOs',
    desc: 'Connect households, restaurants, and shopping marts with nearby Bangalore food banks and community fridges.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { colors, completeOnboarding, isAuthenticated, user } = useApp();
  const [step, setStep] = useState(0);

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const handleNext = async () => {
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }
    await completeOnboarding();
    router.replace(isAuthenticated || user ? '/(tabs)' : '/(auth)/login');
  };

  const handleSkip = async () => {
    await completeOnboarding();
    router.replace(isAuthenticated || user ? '/(tabs)' : '/(auth)/login');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.topRow}>
        <Text style={[styles.brand, { color: colors.green }]}>foodwise</Text>
        <Pressable onPress={handleSkip}>
          <Text style={[styles.skip, { color: colors.muted }]}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={[styles.iconWrap, { backgroundColor: colors.greenSoft }]}>
          <Ionicons name={slide.icon} size={54} color={colors.green} />
        </View>
        <Text style={[styles.title, { color: colors.ink }]}>{slide.title}</Text>
        <Text style={[styles.desc, { color: colors.muted }]}>{slide.desc}</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor: idx === step ? colors.green : colors.line,
                  width: idx === step ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>

        <Pressable style={[styles.cta, { backgroundColor: colors.green }]} onPress={handleNext}>
          <Text style={styles.ctaText}>{isLast ? 'Get Started' : 'Next'}</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: Spacing.xxl, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  skip: { fontSize: 15, fontWeight: '600' },
  body: { alignItems: 'center', paddingHorizontal: Spacing.md },
  iconWrap: {
    width: 112,
    height: 112,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xxl,
  },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: Spacing.md },
  desc: { fontSize: 15, textAlign: 'center', lineHeight: 23 },
  footer: { gap: Spacing.xl },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: Radius.md,
  },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
