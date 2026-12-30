import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

const TABS: Record<string, { name: string; icon: IconName }> = {
  index: { name: 'Works', icon: 'home' },
  quotes: { name: 'Quotes', icon: 'doc' },
  types: { name: 'Types', icon: 'grid' },
  settings: { name: 'Settings', icon: 'sliders' },
};

/** Floating pill with the four tabs, and the round + button beside it. */
export function TabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const [typing, setTyping] = useState(false);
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

  const onQuotes = current.name === 'quotes';
  return (
    <View style={[styles.row, { bottom: 20 + insets.bottom }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          const on = index === state.index;
          return (
            <Pressable
              key={route.key} accessibilityRole="tab" accessibilityLabel={tab.name} accessibilityState={{ selected: on }}
              onPress={() => navigateToTab(route.key)} style={[styles.tab, on && styles.tabOn]}
            >
              <Icon name={tab.icon} size={23} color={on ? 'onPrimary' : 'muted'} />
              {on && (
                <Txt size={15} w={700} color="onPrimary" numberOfLines={1} maxFontSizeMultiplier={1.1}>{tab.name}</Txt>
              )}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button" accessibilityLabel={onQuotes ? 'New quote' : 'New work'}
        onPress={() => router.push(onQuotes ? '/quote/new' : '/work/new')}
        style={({ pressed }) => [styles.plus, pressed && styles.dim]}
      >
        <Icon name="plus" size={27} stroke={2.2} color="onPrimary" />
      </Pressable>
    </View>
  );
}

const shadow = { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)' };

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
  bar: {
    flex: 1, height: 64, padding: 7, gap: 4, borderRadius: 32, flexDirection: 'row', backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.line, ...shadow,
  },
  tab: { flex: 1, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tabOn: { flex: 2.4, backgroundColor: colors.primary },
  plus: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center',
    justifyContent: 'center', ...shadow,
  },
  dim: { opacity: 0.75 },
});
