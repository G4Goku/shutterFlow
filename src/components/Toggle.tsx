import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';

export function Toggle({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}
      style={styles.hit}
    >
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

/** The tick on a row. The row itself is the button. */
export function CheckMark({ on, square, color = 'ok' }: { on: boolean; square?: boolean; color?: 'ok' | 'primary' }) {
  return (
    <View
      style={[
        styles.check, square && styles.square, on && { backgroundColor: colors[color], borderColor: colors[color] },
      ]}
    >
      {on && <Icon name="check" size={15} stroke={3} color="card" />}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 48, width: 54, alignItems: 'flex-end', justifyContent: 'center' },
  track: { width: 50, height: 30, padding: 3, borderRadius: 15, backgroundColor: colors.edge },
  trackOn: { backgroundColor: colors.primary, alignItems: 'flex-end' },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.knob },
  knobOn: { backgroundColor: colors.onPrimary },
  check: {
    width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.edge,
    alignItems: 'center', justifyContent: 'center',
  },
  square: { borderRadius: 8 },
});
