import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';
import { Txt } from './Txt';

/** The corners close in on the amount when the screen opens, like a camera finding focus. */
const focus = {
  animationName: { from: { opacity: 0, transform: [{ scale: 1.08 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } },
  animationDuration: 380,
  animationTimingFunction: 'ease-out',
} as const;

/** The main amount of a screen, framed like a viewfinder. With onPress, the label and amount open a screen. */
export function HeroPanel({ label, amount, onPress, children }: {
  label: string; amount: string; onPress?: () => void; children?: ReactNode;
}) {
  const still = useReducedMotion();
  const top = (
    <>
      <Txt size={15} color="muted">{label}</Txt>
      <Txt size={40} line={50} w={800} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
        {amount}
      </Txt>
    </>
  );
  return (
    <View style={styles.panel}>
      <Animated.View style={[styles.frame, !still && focus]}>
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </Animated.View>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={styles.fill}>{top}</View>
          <Icon name="next" size={20} color="primary" />
        </Pressable>
      ) : top}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 20, borderRadius: 8, backgroundColor: colors.card },
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  corner: { position: 'absolute', width: 24, height: 24, borderColor: colors.primary },
  topLeft: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 8 },
  topRight: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 8 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 8 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  pressed: { opacity: 0.75 },
});
