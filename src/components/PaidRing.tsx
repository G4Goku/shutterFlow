import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/theme/colors';

import { Icon } from './Icon';

const ROUND = 2 * Math.PI * 21;

/** Circle around the work type icon. "part" is received / budget, from 0 to 1. */
export function PaidRing({ part, icon, size = 52 }: { part: number; icon: string; size?: number }) {
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48" fill="none" style={StyleSheet.absoluteFill}>
        <Circle cx={24} cy={24} r={21} stroke={colors.soft} strokeWidth={4} />
        {part > 0 && (
          <Circle
            cx={24} cy={24} r={21} stroke={colors.primary} strokeWidth={4} strokeLinecap="round"
            strokeDasharray={[part * ROUND, ROUND * 2]} transform="rotate(-90 24 24)"
          />
        )}
      </Svg>
      <Icon name={icon} size={Math.round(size * 0.42)} color="primary" />
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });
