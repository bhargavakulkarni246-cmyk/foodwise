import React, { useEffect } from 'react';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../hooks/useAppContext';
import { VoiceProvider } from '../hooks/useVoiceContext';
import { VoiceAssistant } from '../components/VoiceAssistant';
import { CameraScanner } from '../components/CameraScanner';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { isLoadingAuth, colors, isDark } = useApp();
  const segments = useSegments();
  const segList = segments as string[];
  const inAuthOrSplash = segList[0] === '(auth)' || segList[0] === 'index';
  const currentScreen = segList[segList.length - 1] || 'dashboard';

  useEffect(() => {
    if (!isLoadingAuth) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoadingAuth]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.card },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications & Alerts' }} />
        <Stack.Screen name="analytics" options={{ title: 'Waste Analytics' }} />
        <Stack.Screen name="at-risk" options={{ title: 'At-Risk Rescue & Recipes' }} />
        <Stack.Screen name="settings" options={{ title: 'Kitchen & App Settings' }} />
      </Stack>
      {!isLoadingAuth && !inAuthOrSplash ? (
        <>
          <CameraScanner />
          <VoiceAssistant currentScreen={currentScreen} />
        </>
      ) : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <VoiceProvider>
          <RootNavigator />
        </VoiceProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
