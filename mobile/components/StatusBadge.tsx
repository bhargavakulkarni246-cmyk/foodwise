import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Radius } from '../constants/theme';
import { useApp } from '../hooks/useAppContext';

export function StatusBadge({ daysLeft, status }: { daysLeft: number; status?: string }) {
  const { colors } = useApp();

  let bg = colors.greenSoft;
  let fg = colors.green;
  let text = `${daysLeft}d left`;

  const normStatus = (status || '').toLowerCase();
  if (daysLeft < 0 || normStatus === 'expired') {
    bg = colors.redSoft;
    fg = colors.red;
    text = daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : 'Expired';
  } else if (daysLeft === 0) {
    bg = colors.amberSoft;
    fg = colors.amber;
    text = 'Expires today';
  } else if (daysLeft <= 3 || normStatus === 'expiring soon') {
    bg = colors.amberSoft;
    fg = colors.amber;
    text = `${daysLeft}d left`;
  }

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
