import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/colors';

type Props = Pick<PressableProps, 'onLongPress' | 'accessibilityRole' | 'accessibilityState'> & {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string;
};

export function Card({ children, style, onPress, label, ...rest }: Props) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...rest}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 },
  pressed: { opacity: 0.75 },
});
