export type AccountType = 'Household' | 'Restaurant' | 'Shopping Mart';

export interface User {
  id: number;
  username: string;
  email: string;
  display_name: string;
  account_type: AccountType | string;
}

export interface UserSettings {
  user_id?: number;
  weekly_save_goal: number;
  expiry_alert_days: number;
  household_name: string;
  area: string;
  account_type: string;
  lat: number;
  lng: number;
}

export interface FoodItem {
  id: number;
  user_id: number;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  purchase_date: string;
  expiry_date: string;
  use_before_time: string;
  notes: string;
  days_left: number;
  status: 'Fresh' | 'Expiring Soon' | 'Expired' | string;
  urgency_label?: string;
  icon?: string;
  guidance?: {
    use_before_time: string;
    tip?: string;
  };
}

export interface NgoPartner {
  id: number;
  name: string;
  email: string;
  phone: string;
  area: string;
  lat: number;
  lng: number;
  accepted_types: string;
  pickup_hours: string;
  notes: string;
  distance_km?: number;
}

export interface SurplusListing {
  id: number;
  user_id: number;
  business_name: string;
  business_type: string;
  area: string;
  item_name: string;
  category: string;
  quantity: number;
  unit: string;
  use_before_date: string;
  use_before_time: string;
  dietary_tags: string;
  pickup_notes: string;
  contact_phone: string;
  matched_ngo: string;
  status: 'Available' | 'Claimed' | 'Rescued' | string;
  distance_km?: number;
}

export interface DonationRecord {
  id: number;
  item_name: string;
  quantity: number;
  unit: string;
  recipient: string;
  status: 'Available' | 'Claimed' | 'Donated' | string;
  donation_date: string;
}

export interface SageReminder {
  id: number;
  item_id: number;
  item_name: string;
  expiry_date: string;
  days_left: number;
  reminder_type: string;
  message: string;
  is_dismissed: number;
  is_read: number;
}

export interface SageMessage {
  id: number;
  role: 'user' | 'agent' | string;
  content: string;
  created_at?: string;
}

export interface SmartInsight {
  badge?: string;
  title: string;
  body: string;
  action_label?: string;
  action_url?: string;
}

export interface SmartRecipe {
  title: string;
  prep_mins?: number;
  prep_time?: string;
  meal_type?: string;
  dietary?: string;
  matched_items?: (string | { name: string; category?: string; days_left?: number })[];
  matched_summary?: string;
  pantry_needed?: string;
  steps?: string | string[];
  description?: string;
}

export interface TrendPoint {
  date: string;
  label: string;
  consumed: number;
  donated: number;
  wasted: number;
  consumed_pct: number;
  donated_pct: number;
  wasted_pct: number;
}

export interface ActivityLog {
  id: number;
  action_type: string;
  item_name: string;
  category: string;
  quantity: number;
  unit: string;
  detail: string;
  created_at: string;
}

export interface DashboardPayload {
  user: User;
  is_authenticated: boolean;
  items: FoodItem[];
  soon: FoodItem[];
  expired: FoodItem[];
  fresh: FoodItem[];
  total: number;
  soon_count: number;
  expired_count: number;
  fresh_count: number;
  waste_total: number;
  donation_total: number;
  donated_qty: number;
  consumed_total: number;
  weekly_rescued: number;
  saved: number;
  rescue_rate: number;
  goal_pct: number;
  est_rupees_saved: number;
  est_co2_saved: number;
  surplus_count: number;
  top_recipes: SmartRecipe[];
  settings: UserSettings;
  recent_activity: ActivityLog[];
  insights: (string | SmartInsight)[];
  ngos: NgoPartner[];
  trend_7d: TrendPoint[];
  sage: {
    reminders: SageReminder[];
    unread_count: number;
    history?: SageMessage[];
  };
}

export interface NotificationPreferences {
  expiry_reminders: boolean;
  surplus_alerts: boolean;
  ngo_updates: boolean;
  daily_digest: boolean;
}

export interface AnalyticsPayload {
  waste_by_category: { category: string; total: number }[];
  reasons: { reason: string; total: number; cnt: number }[];
  logs: {
    id: number;
    item_name: string;
    category: string;
    quantity: number;
    unit: string;
    reason: string;
    logged_date: string;
  }[];
  waste_total: number;
  consumed_total: number;
  donated_total: number;
  rescued_total: number;
  rescue_pct: number;
  trend_7d: TrendPoint[];
}
