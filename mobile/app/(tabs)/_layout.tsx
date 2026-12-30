import React from 'react';
import { Pressable, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../hooks/useAppContext';
import { useVoice } from '../../hooks/useVoiceContext';

export default function TabsLayout() {
  const { colors, dashboard } = useApp();
  const { openAssistant, openCamera } = useVoice();
  const unread = dashboard?.sage?.unread_count || 0;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.line,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: '800' },
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, gap: 8 }}>
            <Pressable
              onPress={openCamera}
              accessibilityLabel="Scan food photo"
              style={{
                backgroundColor: colors.blueSoft,
                borderRadius: 18,
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="camera" size={19} color={colors.teal} />
            </Pressable>
            <Pressable
              onPress={openAssistant}
              accessibilityLabel="Open Voice Assistant"
              style={{
                backgroundColor: colors.greenSoft,
                borderRadius: 18,
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="mic" size={20} color={colors.green} />
            </Pressable>
          </View>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: 'Inventory',
          tabBarIcon: ({ color, size }) => <Ionicons name="cube-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="surplus"
        options={{
          title: 'Surplus & NGOs',
          tabBarIcon: ({ color, size }) => <Ionicons name="heart-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="sage"
        options={{
          title: 'Sage AI',
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="sparkles-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color as string} />,
        }}
      />
    </Tabs>
  );
}
