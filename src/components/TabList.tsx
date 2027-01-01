import { useNavigation, useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type FlatList, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';

import { TabTitle } from './Screen';
import { SelectActions, SelectHeader, type SelectAction, type Selection } from './Selection';
import { BAR_SPACE } from './TabBar';

type Props<T> = {
  title: string; sub?: string; right?: ReactNode; rows: T[]; draw: (row: T) => ReactElement; empty: ReactElement;
  hint?: ReactElement; selection: Selection; actions: SelectAction[];
  /** The search box. It stays at the top with the title. When "searchText" changes, the results show from the first one. */
  search?: ReactNode; searchText: string;
  /** Cards that fade away when the list is scrolled, and come back at the top. */
  cards?: ReactNode[];
  /** Goes up with the cards, then stays under the search box. */
  filters?: ReactNode;
};

const heightOf = (set: (height: number) => void) => (event: LayoutChangeEvent) => set(event.nativeEvent.layout.height);

/**
 * A tab that is one long list: Works and Quotes.
 * The title and search stay above the list. The cards and filters are in it, so it can be scrolled from there too.
 * Tapping the tab again goes back to the top.
 */
export function TabList<T extends { id: string }>({
  title, sub, right, rows, draw, empty, hint, selection, actions, search, searchText, cards = [], filters,
}: Props<T>) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const list = useRef<FlatList<T | null>>(null);
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => y.set(event.contentOffset.y));
  const [view, setView] = useState(0);
  const [fold, setFold] = useState(0);
  const { active } = selection;
  const shown = cards.filter(Boolean);

  useScrollToTop(list);
  useEffect(() => list.current?.scrollToOffset({ offset: 0, animated: false }), [searchText]);
  // The actions take the place of the bottom bar.
  useEffect(() => navigation.setOptions({ tabBarStyle: active ? { display: 'none' } : undefined }), [navigation, active]);

  // A line under what stays, once rows go behind it.
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [fold, fold + 16], [0, 1], Extrapolation.CLAMP) }));
  // Still in effect while selecting, but locked, so the list does not change or jump.
  const locked = active && styles.locked;

  return (
    <View style={styles.fill}>
      <View style={[styles.pinned, { paddingTop: insets.top + 16 }]}>
        <TabTitle title={title} sub={sub} right={right} />
        {!!search && <View style={locked}>{search}</View>}
      </View>
      <Animated.FlatList
        ref={list}
        style={styles.fill}
        onLayout={heightOf(setView)}
        // The first row, null, is the filters. It sticks to the top.
        data={[null, ...rows]}
        stickyHeaderIndices={STICKY}
        keyExtractor={(row) => row?.id ?? 'filters'}
        renderItem={({ item }) => (item ? <View style={styles.side}>{draw(item)}</View> : (
          <View style={styles.bar}>
            {!!filters && <View style={[styles.filters, locked]}>{filters}</View>}
            <Animated.View style={[styles.edge, edge]} />
          </View>
        ))}
        ItemSeparatorComponent={Gap}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // Never stops with the cards half gone.
        snapToOffsets={fold > 0 ? [0, fold] : undefined}
        snapToEnd={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingBottom: 24 + BAR_SPACE + insets.bottom,
          // Room to scroll the cards away with only a few rows.
          minHeight: rows.length > 0 && fold > 0 ? view + fold : undefined,
        }}
        ListHeaderComponent={
          <View style={[styles.side, locked]} onLayout={heightOf(setFold)}>
            {shown.map((card, index) => (
              <FoldingCard key={index} y={y} start={fold * 0.3 * index} end={fold * Math.min(1, 0.65 + 0.35 * index)}>
                {card}
              </FoldingCard>
            ))}
          </View>
        }
        ListFooterComponent={<View style={styles.side}>{rows.length > 0 ? <View style={styles.hint}>{hint}</View> : empty}</View>}
      />
      {active && <SelectHeader selection={selection} />}
      {active && <SelectActions actions={actions} />}
    </View>
  );
}

/** Sinks back and fades between two places of the scroll, and comes forward again on the way up. */
function FoldingCard({ y, start, end, children }: { y: SharedValue<number>; start: number; end: number; children: ReactNode }) {
  const still = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const gone = end > start ? interpolate(y.get(), [start, end], [0, 1], Extrapolation.CLAMP) : 0;
    return {
      opacity: 1 - gone,
      transform: still ? [] : [{ translateY: gone * (end - start) * 0.2 }, { scale: 1 - gone * 0.1 }],
    };
  });
  return <Animated.View style={[styles.card, style]}>{children}</Animated.View>;
}

/** The header of the list is 0, the filters are 1. */
const STICKY = [1];
const Gap = ({ leadingItem }: { leadingItem: unknown }) => (leadingItem ? <View style={styles.gap} /> : null);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pinned: { paddingHorizontal: 20, paddingBottom: 16, gap: 16 },
  side: { paddingHorizontal: 20 },
  bar: { backgroundColor: colors.bg },
  filters: { paddingHorizontal: 20, paddingBottom: 16 },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.line },
  card: { paddingBottom: 16 },
  locked: { opacity: 0.4, pointerEvents: 'none' },
  gap: { height: 10 },
  hint: { paddingTop: 16 },
});
