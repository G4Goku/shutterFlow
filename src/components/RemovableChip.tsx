import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';
import { Txt } from './Txt';

type Props = { label: string; onRemove: () => void; onPress?: () => void };

export function RemovableChip({ label, onRemove, onPress }: Props) {
  return (
    <View style={styles.chip}>
      <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={styles.name}>
        <Txt size={14} w={600}>{label}</Txt>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} onPress={onRemove} style={styles.remove}>
        <Icon name="close" size={16} color="muted" />
      </Pressable>
    </View>
  );
}

/** Dashed "+ Event" at the end of a row of chips. */
export function AddChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.add, pressed && styles.dim]}>
      <Txt size={14} w={700} color="primary">{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', minHeight: 48, maxWidth: '100%', borderRadius: 24, backgroundColor: colors.soft },
  name: { flexShrink: 1, justifyContent: 'center', paddingLeft: 14, paddingVertical: 6 },
  remove: { width: 42, alignItems: 'center', justifyContent: 'center' },
  add: {
    minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed',
    borderColor: colors.edge, justifyContent: 'center',
  },
  dim: { opacity: 0.6 },
});
