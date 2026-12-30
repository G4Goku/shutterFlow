import { useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import { toAmount } from '@/data/totals';
import { formatIndian } from '@/quote/types';
import { colors } from '@/theme/colors';

import { Txt } from './Txt';

type InputProps = Omit<TextInputProps, 'style'> & { label: string; style?: StyleProp<TextStyle> };

export function Input({ label, style, ...rest }: InputProps) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={colors.muted}
      selectionColor={colors.primary}
      cursorColor={colors.primary}
      keyboardAppearance="dark"
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[styles.input, rest.multiline && styles.tall, style]}
    />
  );
}

export function TextField({ label, ...rest }: InputProps) {
  return (
    <View style={styles.field}>
      <Txt size={14} w={600}>{label}</Txt>
      <Input label={label} {...rest} />
    </View>
  );
}

type MoneyProps = { label: string; value: number; onChange: (amount: number) => void; placeholder?: string };

const money = (value: number) => (value ? formatIndian(value) : '');

export function MoneyField({ label, value, onChange, placeholder = '0' }: MoneyProps) {
  return (
    <TextField
      label={label} value={money(value)} placeholder={placeholder} keyboardType="number-pad"
      onChangeText={(text) => onChange(toAmount(text))}
    />
  );
}

/**
 * The small price box at the end of a row.
 * It shows what is being typed, so a slower save can never put an old number back.
 */
export function MoneyBox({ label, value, onChange }: MoneyProps) {
  const [typed, setTyped] = useState<number>();
  return (
    <Input
      label={label} value={money(typed ?? value)} placeholder="₹0" keyboardType="number-pad" style={styles.box}
      onChangeText={(text) => {
        setTyped(toAmount(text));
        onChange(toAmount(text));
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}

export const styles = StyleSheet.create({
  field: { gap: 6 },
  input: {
    minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: colors.edge, borderRadius: 14,
    backgroundColor: colors.card, color: colors.ink, fontFamily: 'Manrope_500Medium', fontSize: 15,
  },
  tall: { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
  box: { width: 108, textAlign: 'right', fontFamily: 'Manrope_700Bold' },
});
