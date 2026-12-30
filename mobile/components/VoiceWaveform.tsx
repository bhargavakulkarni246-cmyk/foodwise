import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

interface VoiceWaveformProps {
  active: boolean;
  meteringDb?: number | null;
  color: string;
  barCount?: number;
}

export function VoiceWaveform({
  active,
  meteringDb,
  color,
  barCount = 7,
}: VoiceWaveformProps) {
  const bars = useRef(
    Array.from({ length: barCount }, () => new Animated.Value(0.25))
  ).current;

  useEffect(() => {
    if (!active) {
      bars.forEach((b) => {
        Animated.timing(b, {
          toValue: 0.2,
          duration: 220,
          useNativeDriver: true,
        }).start();
      });
      return;
    }

    // Normalize dB (-60..0) to 0.25..1.0 when real metering is available
    const norm =
      typeof meteringDb === 'number' && Number.isFinite(meteringDb)
        ? Math.max(0.25, Math.min(1, (meteringDb + 60) / 55))
        : null;

    if (norm !== null) {
      bars.forEach((b, idx) => {
        const shape = 1 - Math.abs(idx - (barCount - 1) / 2) / (barCount / 1.4);
        const jitter = 0.8 + ((idx * 37 + Math.round(norm * 100)) % 40) / 100;
        const target = Math.max(0.22, Math.min(1, norm * Math.max(0.45, shape) * jitter));
        Animated.timing(b, {
          toValue: target,
          duration: 110,
          useNativeDriver: true,
        }).start();
      });
      return;
    }

    const anims = bars.map((b, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(idx * 90),
          Animated.timing(b, {
            toValue: 0.9,
            duration: 340,
            useNativeDriver: true,
          }),
          Animated.timing(b, {
            toValue: 0.25,
            duration: 340,
            useNativeDriver: true,
          }),
        ])
      )
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [active, meteringDb, bars, barCount]);

  return (
    <View style={styles.row}>
      {bars.map((val, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.bar,
            {
              backgroundColor: color,
              transform: [{ scaleY: val }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    gap: 6,
  },
  bar: {
    width: 5,
    height: 38,
    borderRadius: 4,
  },
});
