import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkPalette, LightPalette, ThemeColors } from '../constants/theme';
import { DashboardPayload, User } from '../types/api';
import * as authService from '../services/authService';
import * as foodwiseService from '../services/foodwiseService';
import {
  registerForPushNotificationsAsync,
  syncLocalExpiryNotifications,
} from '../services/notificationService';

const ONBOARDING_KEY = 'foodwise_onboarding_done';
const THEME_KEY = 'foodwise_theme_mode';

type ThemeMode = 'system' | 'light' | 'dark';

interface AppContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  hasSeenOnboarding: boolean;
  completeOnboarding: () => Promise<void>;
  dashboard: DashboardPayload | null;
  isLoadingDashboard: boolean;
  dashboardError: string | null;
  refreshDashboard: () => Promise<void>;
  setDashboardData: (data: DashboardPayload) => void;
  signIn: (identifier: string, password: string) => Promise<void>;
  signUp: (payload: {
    username: string;
    email: string;
    password: string;
    display_name: string;
    area: string;
    account_type: string;
    include_demo: boolean;
  }) => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  colors: ThemeColors;
  isDark: boolean;
  expoPushToken: string | null;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(true);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
  const colors = isDark ? DarkPalette : LightPalette;

  const setThemeMode = useCallback(async (mode: ThemeMode) => {
    setThemeModeState(mode);
    await AsyncStorage.setItem(THEME_KEY, mode);
  }, []);

  const completeOnboarding = useCallback(async () => {
    setHasSeenOnboarding(true);
    await AsyncStorage.setItem(ONBOARDING_KEY, '1');
  }, []);

  const refreshDashboard = useCallback(async () => {
    setIsLoadingDashboard(true);
    setDashboardError(null);
    try {
      const data = await foodwiseService.getDashboard();
      setDashboard(data);
      setUser(data.user);
      setIsAuthenticated(Boolean(data.is_authenticated));
      if (data.sage?.reminders) {
        syncLocalExpiryNotifications(data.sage.reminders).catch(() => {});
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [seen, savedTheme] = await Promise.all([
          AsyncStorage.getItem(ONBOARDING_KEY),
          AsyncStorage.getItem(THEME_KEY),
        ]);
        if (mounted) {
          setHasSeenOnboarding(seen === '1');
          if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
            setThemeModeState(savedTheme);
          }
        }
        const me = await authService.fetchMe();
        if (mounted) {
          setUser(me.user);
          setIsAuthenticated(Boolean(me.is_authenticated || me.user));
        }
        await refreshDashboard();
        const pushTok = await registerForPushNotificationsAsync();
        if (mounted && pushTok) setExpoPushToken(pushTok);
      } catch {
        // Offline or server not started yet; dashboardError handles retry UI
      } finally {
        if (mounted) setIsLoadingAuth(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshDashboard]);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const res = await authService.loginUser(identifier, password);
      setUser(res.user);
      setIsAuthenticated(true);
      await refreshDashboard();
    },
    [refreshDashboard]
  );

  const signUp = useCallback(
    async (payload: {
      username: string;
      email: string;
      password: string;
      display_name: string;
      area: string;
      account_type: string;
      include_demo: boolean;
    }) => {
      const res = await authService.registerUser(payload);
      setUser(res.user);
      setIsAuthenticated(true);
      await refreshDashboard();
    },
    [refreshDashboard]
  );

  const signOut = useCallback(async () => {
    await authService.logoutUser(expoPushToken);
    setUser(null);
    setIsAuthenticated(false);
    setDashboard(null);
  }, [expoPushToken]);

  const continueAsGuest = useCallback(async () => {
    await refreshDashboard();
  }, [refreshDashboard]);

  return (
    <AppContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        hasSeenOnboarding,
        completeOnboarding,
        dashboard,
        isLoadingDashboard,
        dashboardError,
        refreshDashboard,
        setDashboardData: setDashboard,
        signIn,
        signUp,
        signOut,
        continueAsGuest,
        themeMode,
        setThemeMode,
        colors,
        isDark,
        expoPushToken,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
