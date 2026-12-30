import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { useApp } from './useAppContext';
import { useVoice } from './useVoiceContext';
import {
  consumeItem,
  createItem,
  deleteItem,
  donateItem,
  wasteItem,
} from '../services/foodwiseService';
import { VoiceIntentResult } from '../services/voiceService';

export function useVoiceActionExecutor() {
  const router = useRouter();
  const { setDashboardData, setThemeMode, signOut, refreshDashboard } = useApp();
  const { requestInventoryFilter, requestSurplusTab, closeAssistant, openCamera } = useVoice();

  const navigateScreen = useCallback(
    (screen: string) => {
      switch (screen) {
        case 'dashboard':
          router.navigate('/(tabs)');
          break;
        case 'inventory':
          router.navigate('/(tabs)/inventory');
          break;
        case 'surplus':
          requestSurplusTab('surplus');
          router.navigate('/(tabs)/surplus');
          break;
        case 'ngos':
          requestSurplusTab('ngos');
          router.navigate('/(tabs)/surplus');
          break;
        case 'donations':
          requestSurplusTab('donations');
          router.navigate('/(tabs)/surplus');
          break;
        case 'sage':
          router.navigate('/(tabs)/sage');
          break;
        case 'profile':
          router.navigate('/(tabs)/profile');
          break;
        case 'notifications':
          router.push('/notifications');
          break;
        case 'analytics':
          router.push('/analytics');
          break;
        case 'at_risk':
          router.push('/at-risk');
          break;
        case 'settings':
          router.push('/settings');
          break;
        case 'camera':
          openCamera();
          break;
        default:
          router.navigate('/(tabs)');
          break;
      }
    },
    [router, requestSurplusTab, openCamera]
  );

  const executeIntent = useCallback(
    async (intent: VoiceIntentResult): Promise<{ executed: boolean; summary?: string }> => {
      const p = intent.params || {};
      switch (intent.action) {
        case 'NAVIGATE': {
          navigateScreen(String(p.screen || 'dashboard'));
          return { executed: true, summary: `Opened ${String(p.screen || 'dashboard')}` };
        }
        case 'SEARCH_INVENTORY': {
          const query = String(p.query || '');
          requestInventoryFilter({ query, category: 'All', status: 'All' });
          router.navigate('/(tabs)/inventory');
          return { executed: true, summary: `Searching "${query}"` };
        }
        case 'FILTER_INVENTORY': {
          requestInventoryFilter({
            query: '',
            category: p.category ? String(p.category) : 'All',
            status: (p.status as 'All' | 'Expiring Soon' | 'Expired' | 'Fresh') || 'All',
          });
          router.navigate('/(tabs)/inventory');
          return { executed: true, summary: `Filtered ${String(p.category || p.status || 'All')}` };
        }
        case 'ADD_ITEM': {
          const itemName = String(p.name || 'Grocery Item');
          const res = await createItem({
            name: itemName,
            category: String(p.category || 'Other'),
            quantity: Number(p.quantity) || 1,
            unit: String(p.unit || 'pcs'),
            expiry_date:
              String(p.expiry_date || '') ||
              new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
          });
          setDashboardData(res.dashboard);
          requestInventoryFilter({ query: '', category: 'All', status: 'All' });
          router.navigate('/(tabs)/inventory');
          return { executed: true, summary: `Added ${res.item?.name || itemName} → Inventory` };
        }
        case 'CONSUME_ITEM': {
          const id = Number(p.item_id);
          if (!id) return { executed: false };
          const res = await consumeItem(id);
          setDashboardData(res.dashboard);
          return { executed: true, summary: `Marked ${String(p.name || 'item')} used` };
        }
        case 'DONATE_ITEM': {
          const id = Number(p.item_id);
          if (!id) return { executed: false };
          const res = await donateItem(id);
          setDashboardData(res.dashboard);
          return { executed: true, summary: `Donated ${String(p.name || 'item')}` };
        }
        case 'WASTE_ITEM': {
          const id = Number(p.item_id);
          if (!id) return { executed: false };
          const res = await wasteItem(id, String(p.reason || 'Spoiled'));
          setDashboardData(res.dashboard);
          return { executed: true, summary: `Logged waste: ${String(p.name || 'item')}` };
        }
        case 'DELETE_ITEM': {
          const id = Number(p.item_id);
          if (!id) return { executed: false };
          const res = await deleteItem(id);
          setDashboardData(res.dashboard);
          return { executed: true, summary: `Deleted ${String(p.name || 'item')}` };
        }
        case 'GET_NGOS': {
          requestSurplusTab('ngos');
          router.navigate('/(tabs)/surplus');
          return { executed: true, summary: 'Opened Bangalore NGOs' };
        }
        case 'GET_RECIPES': {
          router.push('/at-risk');
          return { executed: true, summary: 'Opened rescue recipes' };
        }
        case 'GET_EXPIRING':
        case 'GET_STATS':
        case 'ASK_SAGE':
        case 'HELP': {
          await refreshDashboard().catch(() => {});
          return { executed: true };
        }
        case 'SET_THEME': {
          const mode = p.mode === 'dark' || p.mode === 'light' ? p.mode : 'system';
          await setThemeMode(mode);
          return { executed: true, summary: `Theme: ${mode}` };
        }
        case 'LOGOUT': {
          closeAssistant();
          await signOut();
          router.replace('/(auth)/login');
          return { executed: true, summary: 'Signed out' };
        }
        default:
          return { executed: false };
      }
    },
    [
      navigateScreen,
      requestInventoryFilter,
      requestSurplusTab,
      router,
      setDashboardData,
      setThemeMode,
      signOut,
      refreshDashboard,
      closeAssistant,
    ]
  );

  return { executeIntent };
}
