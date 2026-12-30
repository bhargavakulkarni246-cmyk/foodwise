import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../constants/config';

const TOKEN_KEY = 'foodwise_auth_token';
const CUSTOM_API_KEY = 'foodwise_custom_api_url';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function getStoredToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return await AsyncStorage.getItem(TOKEN_KEY);
    }
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (token) {
        await AsyncStorage.setItem(TOKEN_KEY, token);
      } else {
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
      return;
    }
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function getApiBaseUrl(): Promise<string> {
  try {
    const custom = await AsyncStorage.getItem(CUSTOM_API_KEY);
    if (custom && custom.trim()) {
      let cleaned = custom.trim().replace(/\/+$/, '');
      // Fix common accidental typos for local LAN Flask servers (e.g. https://10.x.x.x:500)
      if (/^https:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1)/.test(cleaned)) {
        cleaned = cleaned.replace(/^https:\/\//, 'http://');
      }
      if (/:500$/.test(cleaned)) {
        cleaned = cleaned.replace(/:500$/, ':5000');
      }
      return cleaned;
    }
  } catch {
    // fallback
  }
  return API_BASE_URL;
}

export async function setCustomApiBaseUrl(url: string | null): Promise<void> {
  if (!url || !url.trim()) {
    await AsyncStorage.removeItem(CUSTOM_API_KEY);
  } else {
    let cleaned = url.trim().replace(/\/+$/, '');
    if (/^https:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.0\.0\.1)/.test(cleaned)) {
      cleaned = cleaned.replace(/^https:\/\//, 'http://');
    }
    if (/:500$/.test(cleaned)) {
      cleaned = cleaned.replace(/:500$/, ':5000');
    }
    await AsyncStorage.setItem(CUSTOM_API_KEY, cleaned);
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: Record<string, unknown>;
  tokenOverride?: string | null;
};

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const baseUrl = await getApiBaseUrl();
  const token = options.tokenOverride !== undefined ? options.tokenOverride : await getStoredToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      `Unable to reach FoodWise server at ${baseUrl}. Check your connection or server URL in Settings.`,
      0
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new ApiError(`Server returned invalid response (${response.status}).`, response.status);
  }

  if (!response.ok || data.ok === false) {
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(msg, response.status);
  }

  return data as T;
}
