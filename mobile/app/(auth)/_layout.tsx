import React from 'react';
import { Stack } from 'expo-router';
import { useApp } from '../../hooks/useAppContext';

export default function AuthLayout() {
  const { colors } = useApp();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  );
}
