import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { colors } from '@/theme/colors';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

const TABS: Record<string, { name: string; icon: IconName }> = {
  index: { name: 'Works', icon: 'home' },
  quotes: { name: 'Quotes', icon: 'doc' },
  types: { name: 'Types', icon: 'grid' },
  settings: { name: 'Settings', icon: 'sliders' },
};
/** Space between the edge of the bar and the tabs. */
const EDGE = 6;

/** Floating bar with the four tabs, and the round + button beside it, like the shutter button of a camera. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [typing, setTyping] = useState(false);
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', () => setTyping(true)),
      Keyboard.addListener('keyboardDidHide', () => setTyping(false)),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, []);
  const current = state.routes[state.index];
  // A tab hides the bar while rows are being selected (see TabList).
  const hidden = StyleSheet.flatten(descriptors[current.key].options.tabBarStyle)?.display === 'none';
  if (typing || hidden) return null;

  // The tab that is open already hears the press too, and goes back to its top (see TabList).
  const press = (key: string) => {
    const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!event.defaultPrevented) navigateToTab(key);
  };
  const onQuotes = current.name === 'quotes';
  const tabWidth = width / state.routes.length;
  return (
    <View style={[styles.row, { bottom: 20 + insets.bottom }]} pointerEvents="box-none">
      <View style={styles.bar}>
        <View
          style={styles.tabs} accessibilityRole="tablist"
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          {width > 0 && (
            <Animated.View
              style={[styles.mark, {
                width: tabWidth, transform: [{ translateX: tabWidth * state.index }],
                transitionProperty: 'transform', transitionDuration: still ? 0 : 220,
              }]}
            />
          )}
          {state.routes.map((route, index) => {
            const tab = TABS[route.name];
            const on = index === state.index;
            return (
              <Pressable
                key={route.key} accessibilityRole="tab" accessibilityLabel={tab.name} accessibilityState={{ selected: on }}
                onPress={() => press(route.key)} style={styles.tab}
              >
                <Icon name={tab.icon} size={22} color={on ? 'primary' : 'muted'} />
                <Txt
                  size={11} line={15} w={700} color={on ? 'primary' : 'muted'} numberOfLines={1} maxFontSizeMultiplier={1}
                >
                  {tab.name}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Pressable
        accessibilityRole="button" accessibilityLabel={onQuotes ? 'New quote' : 'New work'}
        onPress={() => router.push(onQuotes ? '/quote/new' : '/work/new')}
        style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
      >
        <View style={styles.disc}><Icon name="plus" size={27} stroke={2.2} color="onPrimary" /></View>
      </Pressable>
    </View>
  );
}

const shadow = { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)' };

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  bar: {
    flex: 1, height: 66, padding: EDGE - 1, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1,
    borderColor: colors.line, ...shadow,
  },
  tabs: { flex: 1, flexDirection: 'row' },
  mark: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 14, backgroundColor: colors.soft },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: {
    width: 66, height: 66, padding: 4, borderRadius: 33, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.bg,
    ...shadow,
  },
  disc: { flex: 1, borderRadius: 27, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.95 }] },
});
