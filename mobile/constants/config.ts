import { Platform } from 'react-native';

const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:5000' : 'http://127.0.0.1:5000';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_LOCAL_URL
).replace(/\/+$/, '');

export const FOOD_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Bakery',
  'Grains',
  'Cooked Meals',
  'Packaged / Mart',
  'Other',
] as const;

export const FOOD_UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'bunch', 'pack', 'portions'] as const;

export const ACCOUNT_TYPES = ['Household', 'Restaurant', 'Shopping Mart'] as const;

export const BANGALORE_AREAS = [
  'Bangalore (Central / MG Road)',
  'Koramangala',
  'Indiranagar',
  'HSR Layout',
  'Whitefield',
  'Jayanagar',
  'JP Nagar',
  'BTM Layout',
  'Malleswaram',
  'Rajajinagar',
  'Marathahalli',
  'Electronic City',
  'Hebbal',
  'Yelahanka',
  'Banashankari',
  'Bannerghatta Road',
  'Bellandur',
  'Sarjapur Road',
  'Kengeri',
  'Devanahalli',
] as const;

export const CATEGORY_ICONS: Record<string, string> = {
  Vegetables: '🥬',
  Fruits: '🍎',
  Dairy: '🥛',
  Bakery: '🍞',
  Grains: '🌾',
  'Cooked Meals': '🍛',
  'Packaged / Mart': '🛒',
  Other: '🧺',
};
