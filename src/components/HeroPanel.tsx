import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';
import { Txt } from './Txt';

/** With onPress, the label and amount open a screen. The children stay separate. */
export function HeroPanel({ label, amount, onPress, children }: {
  label: string; amount: string; onPress?: () => void; children?: ReactNode;
}) {
  const top = (
    <>
      <Txt size={14} color="heroMuted">{label}</Txt>
      <Txt size={38} line={48} w={800} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
        {amount}
      </Txt>
    </>
  );
  return (
    <View style={styles.panel}>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <View style={styles.fill}>{top}</View>
          <Icon name="next" size={20} />
        </Pressable>
      ) : top}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 20, borderRadius: 24, backgroundColor: colors.soft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  pressed: { opacity: 0.75 },
});
