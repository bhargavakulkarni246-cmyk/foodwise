import { apiRequest } from './apiClient';
import {
  AnalyticsPayload,
  DashboardPayload,
  DonationRecord,
  FoodItem,
  NgoPartner,
  NotificationPreferences,
  SageReminder,
  SmartRecipe,
  SurplusListing,
  UserSettings,
} from '../types/api';

export async function getDashboard(): Promise<DashboardPayload> {
  const res = await apiRequest<{ ok: boolean; data: DashboardPayload }>('/api/dashboard');
  return res.data;
}

export async function getItems(params?: {
  q?: string;
  category?: string;
  status?: string;
}): Promise<FoodItem[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.category) search.set('category', params.category);
  if (params?.status) search.set('status', params.status);
  const qs = search.toString();
  const res = await apiRequest<{ ok: boolean; items: FoodItem[] }>(
    `/api/items${qs ? `?${qs}` : ''}`
  );
  return res.items;
}

export async function createItem(payload: {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_date: string;
  use_before_time?: string;
  notes?: string;
}): Promise<{ item: FoodItem; dashboard: DashboardPayload; message: string }> {
  return apiRequest('/api/items', { method: 'POST', body: payload });
}

export async function updateItem(
  itemId: number,
  payload: Partial<{
    name: string;
    category: string;
    quantity: number;
    unit: string;
    expiry_date: string;
    use_before_time: string;
    notes: string;
  }>
): Promise<{ item: FoodItem; dashboard: DashboardPayload; message: string }> {
  return apiRequest(`/api/items/${itemId}`, { method: 'PATCH', body: payload });
}

export async function deleteItem(itemId: number): Promise<{ dashboard: DashboardPayload; message: string }> {
  return apiRequest(`/api/items/${itemId}`, { method: 'DELETE' });
}

export async function adjustItemQuantity(
  itemId: number,
  delta: number
): Promise<{ quantity: number; min_reached?: boolean; message?: string; dashboard?: DashboardPayload }> {
  return apiRequest(`/api/items/${itemId}/quantity`, {
    method: 'PATCH',
    body: { delta },
  });
}

export async function consumeItem(itemId: number, quantity?: number) {
  return apiRequest<{
    ok: boolean;
    undo_token: string;
    message: string;
    dashboard: DashboardPayload;
  }>(`/api/items/${itemId}/consume`, {
    method: 'POST',
    body: quantity !== undefined ? { quantity } : {},
  });
}

export async function donateItem(itemId: number, recipient = '', quantity?: number) {
  return apiRequest<{
    ok: boolean;
    undo_token: string;
    message: string;
    dashboard: DashboardPayload;
  }>(`/api/items/${itemId}/donate`, {
    method: 'POST',
    body: { recipient, ...(quantity !== undefined ? { quantity } : {}) },
  });
}

export async function wasteItem(itemId: number, reason = 'Expired', quantity?: number) {
  return apiRequest<{
    ok: boolean;
    undo_token: string;
    message: string;
    dashboard: DashboardPayload;
  }>(`/api/items/${itemId}/waste`, {
    method: 'POST',
    body: { reason, ...(quantity !== undefined ? { quantity } : {}) },
  });
}

export async function undoActivity(undoToken: string) {
  return apiRequest<{ ok: boolean; message: string; dashboard: DashboardPayload }>(
    '/api/activity/undo',
    { method: 'POST', body: { undo_token: undoToken } }
  );
}

export async function publishItemToSurplus(itemId: number) {
  return apiRequest<{ ok: boolean; message: string }>(`/api/items/${itemId}/publish-surplus`, {
    method: 'POST',
    body: {},
  });
}

export async function getSurplusListings(): Promise<SurplusListing[]> {
  const res = await apiRequest<{ ok: boolean; listings: SurplusListing[] }>('/api/surplus');
  return res.listings;
}

export async function createSurplusListing(payload: {
  business_name: string;
  business_type: string;
  area: string;
  item_name: string;
  category: string;
  quantity: number;
  unit: string;
  use_before_date: string;
  use_before_time: string;
  dietary_tags?: string;
  pickup_notes?: string;
  contact_phone?: string;
  matched_ngo?: string;
}) {
  return apiRequest<{ ok: boolean; listings: SurplusListing[]; message: string }>('/api/surplus', {
    method: 'POST',
    body: payload,
  });
}

export async function claimSurplusListing(listingId: number, ngoName?: string) {
  return apiRequest<{ ok: boolean; status: string; matched_ngo: string; message: string }>(
    `/api/surplus/${listingId}/claim`,
    { method: 'POST', body: ngoName ? { ngo_name: ngoName } : {} }
  );
}

export async function rescueSurplusListing(listingId: number) {
  return apiRequest<{ ok: boolean; status: string; message: string }>(
    `/api/surplus/${listingId}/rescue`,
    { method: 'POST', body: {} }
  );
}

export async function getDonations(): Promise<{ donations: DonationRecord[]; ngos: NgoPartner[] }> {
  return apiRequest('/api/donations');
}

export async function updateDonationStatus(donationId: number, status: 'Available' | 'Claimed' | 'Donated') {
  return apiRequest<{ ok: boolean; status: string; message: string }>(
    `/api/donations/${donationId}/status`,
    { method: 'POST', body: { status } }
  );
}

export async function notifyNgoForItem(itemId: number, ngoId?: number) {
  return apiRequest<{
    ok: boolean;
    status: string;
    ngo_name: string;
    ngo_email: string;
    drafted_message: string;
  }>(`/api/at-risk/${itemId}/notify`, {
    method: 'POST',
    body: ngoId ? { ngo_id: ngoId } : {},
  });
}

export async function getSmartRecipes(mealType?: string, dietary?: string): Promise<SmartRecipe[]> {
  const params = new URLSearchParams();
  if (mealType) params.set('meal_type', mealType);
  if (dietary) params.set('dietary', dietary);
  const qs = params.toString();
  const res = await apiRequest<{ ok: boolean; recipes: SmartRecipe[] }>(
    `/api/recipes${qs ? `?${qs}` : ''}`
  );
  return res.recipes;
}

export async function getAnalytics(): Promise<AnalyticsPayload> {
  return apiRequest('/api/analytics');
}

export async function getAgentStatus() {
  return apiRequest<{
    ok: boolean;
    agent: {
      reminders: SageReminder[];
      unread_count: number;
      history: { id: number; role: string; content: string; created_at?: string }[];
    };
  }>('/api/agent/status');
}

export async function askSage(question: string) {
  return apiRequest<{ ok: boolean; answer: string }>('/api/agent/chat', {
    method: 'POST',
    body: { question },
  });
}

export async function clearSageHistory() {
  return apiRequest('/api/agent/clear', { method: 'POST', body: {} });
}

export async function dismissSageReminder(reminderId: number) {
  return apiRequest(`/api/agent/reminders/${reminderId}/dismiss`, { method: 'POST', body: {} });
}

export async function readAllSageReminders() {
  return apiRequest('/api/agent/reminders/read-all', { method: 'POST', body: {} });
}

export async function updateSettings(payload: Partial<UserSettings>) {
  return apiRequest<{ ok: boolean; message: string; dashboard: DashboardPayload }>(
    '/api/settings',
    { method: 'POST', body: payload }
  );
}

export async function getNotificationsFeed() {
  return apiRequest<{
    ok: boolean;
    reminders: SageReminder[];
    unread_count: number;
    ngo_notifications: {
      id: number;
      item_name: string;
      ngo_name: string;
      ngo_email: string;
      sent_at: string;
      status: string;
      message: string;
    }[];
    preferences: NotificationPreferences;
  }>('/api/notifications');
}

export async function updateNotificationPreferences(prefs: Partial<NotificationPreferences>) {
  return apiRequest<{ ok: boolean; preferences: NotificationPreferences; message: string }>(
    '/api/notifications/preferences',
    { method: 'POST', body: prefs }
  );
}
