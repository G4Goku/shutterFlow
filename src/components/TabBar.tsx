import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Fragment, useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { colors } from '@/theme/colors';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

const TABS: Record<string, { name: string; icon: IconName }> = {
  index: { name: 'Works', icon: 'home' },
  calendar: { name: 'Calendar', icon: 'calendar' },
  quotes: { name: 'Quotes', icon: 'doc' },
  settings: { name: 'Settings', icon: 'sliders' },
};
const HEIGHT = 64;
/** How far the round button stands out above the bar. */
const RAISED = 14;
/** What the bar covers at the bottom of a tab, without the phone's own bar. */
export const BAR_SPACE = HEIGHT + RAISED;
const MARK = 56;

/**
 * Bar over the whole width: two tabs, the round + button like the shutter of a camera, two tabs.
 * All five have the same room, so the names are never squeezed.
 */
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
  const middle = state.routes.length / 2;
  const room = width / (state.routes.length + 1);
  const place = state.index < middle ? state.index : state.index + 1;
  return (
    <View
      style={[styles.bar, { height: HEIGHT + insets.bottom, paddingBottom: insets.bottom }]} accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <Animated.View
          style={[styles.mark, {
            transform: [{ translateX: room * place + (room - MARK) / 2 }],
            transitionProperty: 'transform', transitionDuration: still ? 0 : 220,
          }]}
        />
      )}
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        const on = index === state.index;
        return (
          <Fragment key={route.key}>
            {index === middle && (
              <View style={styles.tab}>
                <Pressable
                  accessibilityRole="button" accessibilityLabel={onQuotes ? 'New quote' : 'New work'}
                  onPress={() => router.push(onQuotes ? '/quote/new' : '/work/new')} hitSlop={4}
                  style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
                >
                  <View style={styles.disc}><Icon name="plus" size={28} stroke={2.2} color="onPrimary" /></View>
                </Pressable>
              </View>
            )}
            <Pressable
              accessibilityRole="tab" accessibilityLabel={tab.name} accessibilityState={{ selected: on }}
              onPress={() => press(route.key)} style={styles.tab}
            >
              <View style={styles.icon}><Icon name={tab.icon} size={24} color={on ? 'primary' : 'muted'} /></View>
              <Txt
                size={12} line={16} w={on ? 700 : 600} color={on ? 'primary' : 'muted'} numberOfLines={1}
                maxFontSizeMultiplier={1.1}
              >
                {tab.name}
              </Txt>
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: colors.card,
    borderTopWidth: 1, borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: 7, gap: 3 },
  icon: { height: 30, justifyContent: 'center' },
  mark: { position: 'absolute', top: 7, left: 0, width: MARK, height: 30, borderRadius: 15, backgroundColor: colors.soft },
  // The ring of the background colour cuts the button out of the bar.
  plus: {
    position: 'absolute', top: -RAISED - 1, width: 68, height: 68, padding: 5, borderRadius: 34, borderWidth: 2,
    borderColor: colors.primary, backgroundColor: colors.bg, boxShadow: `0 0 0 5px ${colors.bg}`,
  },
  disc: { flex: 1, borderRadius: 27, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
});
