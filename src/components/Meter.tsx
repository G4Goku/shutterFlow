import Svg, { Line } from 'react-native-svg';

import { colors } from '@/theme/colors';

const TICKS = 48;

/** How many of the ticks are lit. Something paid always shows, and only the full amount lights them all. */
export const litTicks = (part: number, ticks: number) =>
  part <= 0 ? 0 : part >= 1 ? ticks : Math.min(ticks - 1, Math.max(1, Math.round(part * ticks)));

/** A scale like the one in a camera. "part" is received / budget, from 0 to 1. */
export function Meter({ part }: { part: number }) {
  const lit = litTicks(part, TICKS);
  return (
    <Svg width="100%" height={14} viewBox={`0 0 ${TICKS * 3 - 2} 14`} preserveAspectRatio="none" fill="none">
      <Line x1={0} y1={7} x2={TICKS * 3 - 2} y2={7} stroke={colors.line} strokeWidth={14} strokeDasharray={[1, 2]} />
      {lit > 0 && (
        <Line x1={0} y1={7} x2={lit * 3 - 2} y2={7} stroke={colors.primary} strokeWidth={14} strokeDasharray={[1, 2]} />
      )}
    </Svg>
  );
}
