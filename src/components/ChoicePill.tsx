import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Txt } from './Txt';

export function ChoicePill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => [styles.pill, on && styles.on, pressed && styles.dim]}
    >
      <Txt size={14} w={700} color={on ? 'onPrimary' : 'ink'}>{label}</Txt>
    </Pressable>
  );
}

/** Pills that wrap, with one selected. */
export function Choices({ options, value, onPick }: {
  options: string[]; value: string; onPick: (option: string) => void;
}) {
  return (
    <View style={styles.wrap}>
      {options.map((option) => (
        <ChoicePill key={option} label={option} on={option === value} onPress={() => onPick(option)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.card, justifyContent: 'center',
  },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  dim: { opacity: 0.6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
