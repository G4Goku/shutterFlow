import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Txt } from './Txt';

export function HeroPanel({ label, amount, children }: { label: string; amount: string; children?: ReactNode }) {
  return (
    <View style={styles.panel}>
      <Txt size={14} color="heroMuted">{label}</Txt>
      <Txt size={38} line={48} w={800} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
        {amount}
      </Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ panel: { padding: 20, borderRadius: 24, backgroundColor: colors.soft } });
