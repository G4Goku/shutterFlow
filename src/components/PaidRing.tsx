import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';
import { litTicks } from './Meter';

const TICKS = 24;
const ROUND = 2 * Math.PI * 21;
const MARK = 2.4;
const SPACE = ROUND / TICKS - MARK;

/** Ticks around the work type icon, like a lens dial. "part" is received / budget, from 0 to 1. */
export function PaidRing({ part, icon, size = 52 }: { part: number; icon: string; size?: number }) {
  const lit = litTicks(part, TICKS);
  // The last space is longer than the circle, so nothing repeats after the lit ticks.
  const dashes = Array.from({ length: lit }, (_, i) => [MARK, i === lit - 1 ? ROUND * 2 : SPACE]).flat();
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48" fill="none" style={StyleSheet.absoluteFill}>
        <Circle cx={24} cy={24} r={21} stroke={colors.line} strokeWidth={5} strokeDasharray={[MARK, SPACE]} transform="rotate(-90 24 24)" />
        {lit > 0 && (
          <Circle
            cx={24} cy={24} r={21} stroke={colors.primary} strokeWidth={5} strokeDasharray={dashes}
            transform="rotate(-90 24 24)"
          />
        )}
      </Svg>
      <Icon name={icon} size={Math.round(size * 0.4)} color="primary" />
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });
