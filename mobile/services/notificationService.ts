import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { apiRequest } from './apiClient';
import { SageReminder } from '../types/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('foodwise-expiry', {
      name: 'Expiry & Rescue Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#059669',
    });
  }

  if (!Device.isDevice) {
    // Emulators/simulators can still use local notifications, but Expo push tokens require a physical device.
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    if (existingStatus !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) {
    // Project ID is populated after `eas init`; local notifications still work without it.
    return null;
  }

  try {
    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenData.data;
    await apiRequest('/api/notifications/token', {
      method: 'POST',
      body: { expo_push_token: token, platform: Platform.OS },
    });
    return token;
  } catch {
    return null;
  }
}

export async function syncLocalExpiryNotifications(reminders: SageReminder[]): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    await Notifications.cancelAllScheduledNotificationsAsync();
    const urgent = reminders.filter((r) => r.days_left >= 0 && r.days_left <= 2).slice(0, 5);
    for (let idx = 0; idx < urgent.length; idx += 1) {
      const item = urgent[idx];
      await Notifications.scheduleNotificationAsync({
        content: {
          title:
            item.days_left === 0
              ? `Use today: ${item.item_name}`
              : `Expiring in ${item.days_left}d: ${item.item_name}`,
          body: item.message,
          data: { itemId: item.item_id, screen: 'at-risk' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 60 * (idx + 1) * 15, // Staggered local reminder alerts
          repeats: false,
        },
      });
    }
  } catch {
    // Non-fatal on unsupported environments
  }
}
