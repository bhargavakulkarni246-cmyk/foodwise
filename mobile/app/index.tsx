import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useApp } from '../hooks/useAppContext';

export default function Index() {
  const { isLoadingAuth, hasSeenOnboarding, isAuthenticated, user, colors } = useApp();

  if (isLoadingAuth) {
    return (
      <View style={[styles.center, { backgroundColor: colors.obsidian }]}>
        <View style={styles.logo}>
          <Text style={styles.logoLetter}>F</Text>
        </View>
        <Text style={styles.brand}>foodwise</Text>
        <Text style={styles.tagline}>Smart Kitchen & Zero-Waste Rescue</Text>
        <ActivityIndicator color={colors.mintGlow} style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!hasSeenOnboarding) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  if (isAuthenticated || user) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(auth)/login" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  logoLetter: {
    color: '#ffffff',
    fontSize: 34,
    fontWeight: '800',
  },
  brand: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  tagline: {
    color: '#a7f3d0',
    fontSize: 13,
    marginTop: 4,
  },
});
