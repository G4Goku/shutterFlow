import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme/colors';

const PATHS = {
  rings: 'M9 9a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11M15 4a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11',
  drop: 'M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z',
  heart: 'M12 20s-8-4.8-8-10.5A4.3 4.3 0 0 1 12 7.5a4.3 4.3 0 0 1 8 2C20 15.2 12 20 12 20z',
  cake: 'M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 15.5h16M12 11V7.5M12 4v.4',
  gem: 'M7 4h10l4 5-9 11L3 9zM3 9h18',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10.3a3 3 0 1 0 0 6a3 3 0 0 0 0-6',
  doc: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M10 12h5M10 16h5',
  home: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  sliders: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M7 7l10 10M17 7L7 17',
  check: 'M5 12l5 5 9-10',
  dots: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13M15.2 15.2L20 20',
  calendar: 'M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7',
};

export type IconName = keyof typeof PATHS;

type Props = { name: string; size?: number; color?: keyof typeof colors; stroke?: number };

/** Work types keep their icon name in the database. An unknown name shows the camera. */
export function Icon({ name, size = 22, color = 'ink', stroke = 1.8 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={PATHS[name as IconName] ?? PATHS.camera}
        stroke={colors[color]}
        strokeWidth={name === 'dots' ? 2.8 : stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
