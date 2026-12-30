import { apiRequest, setStoredToken } from './apiClient';
import { User } from '../types/api';

export interface AuthResponse {
  ok: boolean;
  token: string;
  user: User;
  message?: string;
}

export interface MeResponse {
  ok: boolean;
  user: User | null;
  is_authenticated: boolean;
  users_count: number;
}

export async function fetchMe(): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/auth/me');
}

export async function loginUser(identifier: string, password: string): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
  await setStoredToken(res.token);
  return res;
}

export async function registerUser(payload: {
  username: string;
  email: string;
  password: string;
  display_name: string;
  area: string;
  account_type: string;
  include_demo: boolean;
}): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
  });
  await setStoredToken(res.token);
  return res;
}

export async function logoutUser(expoPushToken?: string | null): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      body: expoPushToken ? { expo_push_token: expoPushToken } : {},
    });
  } finally {
    await setStoredToken(null);
  }
}

export async function requestPasswordReset(email: string): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  return apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: { email, code, new_password: newPassword },
  });
}

export async function updateProfile(payload: {
  display_name?: string;
  account_type?: string;
  current_password?: string;
  new_password?: string;
}): Promise<{ ok: boolean; user: User; message: string }> {
  return apiRequest('/api/auth/profile', {
    method: 'PATCH',
    body: payload,
  });
}
