import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors } from '@/theme/colors';

const FONTS = {
  500: 'Manrope_500Medium', 600: 'Manrope_600SemiBold', 700: 'Manrope_700Bold', 800: 'Manrope_800ExtraBold',
} as const;

type Props = TextProps & { size?: number; w?: keyof typeof FONTS; color?: keyof typeof colors; line?: number };

/** All text in the app. The weight picks the font file, so fontWeight is never used. */
export function Txt({ size = 16, w = 500, color = 'ink', line, style, ...rest }: Props) {
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        styles.base,
        {
          color: colors[color], fontFamily: FONTS[w], fontSize: size, lineHeight: line ?? Math.round(size * 1.38),
          letterSpacing: size >= 18 && w === 800 ? -size * 0.025 : 0,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ base: { includeFontPadding: false } });
