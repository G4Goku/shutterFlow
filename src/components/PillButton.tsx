import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/colors';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

type Props = {
  label: string; onPress: () => void; kind?: 'main' | 'quiet' | 'outline' | 'danger'; icon?: IconName;
  small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
};

const LOOK = {
  main: { fill: colors.primary, border: colors.primary, text: 'onPrimary' },
  quiet: { fill: colors.soft, border: colors.soft, text: 'primary' },
  outline: { fill: 'transparent', border: colors.line, text: 'ink' },
  danger: { fill: 'transparent', border: colors.due, text: 'due' },
} as const;

export function PillButton({ label, onPress, kind = 'main', icon, small, disabled, style }: Props) {
  const look = LOOK[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill, small ? styles.small : styles.large,
        { backgroundColor: look.fill, borderColor: look.border }, (pressed || disabled) && styles.dim, style,
      ]}
    >
      {icon && <Icon name={icon} size={20} color={look.text} />}
      <Txt size={small ? 15 : 16} w={700} color={look.text} style={styles.label}>{label}</Txt>
    </Pressable>
  );
}

/** Text-only button, like "+ Add". */
export function LinkButton({ label, onPress, center }: { label: string; onPress: () => void; center?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.link, center && styles.center, pressed && styles.dim]}
    >
      <Txt size={15} w={700} color="primary" style={center && styles.label}>{label}</Txt>
    </Pressable>
  );
}

export function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={2}
      style={({ pressed }) => [styles.round, pressed && styles.dim]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

/** The small three dots at the end of a row. */
export function DotsButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.dots, pressed && styles.dim]}
    >
      <View><Icon name="dots" size={20} color="muted" /></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1 },
  large: { minHeight: 54, borderRadius: 16, paddingHorizontal: 22 },
  small: { minHeight: 48, borderRadius: 14, paddingHorizontal: 16 },
  label: { textAlign: 'center', flexShrink: 1 },
  dim: { opacity: 0.6 },
  link: { minHeight: 48, paddingHorizontal: 4, justifyContent: 'center' },
  center: { alignItems: 'center' },
  round: {
    width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  dots: { width: 40, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
