import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View, type AccessibilityRole, type AccessibilityState } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';

import { LinkButton, PillButton, RoundButton } from './PillButton';
import { CheckMark } from './Toggle';
import { Txt } from './Txt';

/**
 * Selecting many rows of a list: hold one to start, tap the others, then use the buttons at the bottom.
 *   const selection = useSelection(rows.map((row) => row.id));
 *   <Pressable {...selection.bind(row.id, () => open(row))}>
 *   <Screen selection={selection} actions={[...]}>
 */

export type SelectAction = { label: string; onPress: () => void; danger?: boolean };
export type Selection = ReturnType<typeof useSelection>;

/** "ids" are the rows on screen now. A row that is deleted or filtered out is no longer selected. */
export function useSelection(ids: string[]) {
  const [picked, setPicked] = useState<string[]>([]);
  const selected = ids.filter((id) => picked.includes(id));
  const active = selected.length > 0;
  const clear = () => setPicked([]);

  // The back button of the phone stops selecting first.
  useFocusEffect(useCallback(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicked([]);
      return true;
    });
    return () => sub.remove();
  }, [active]));

  const toggle = (id: string) =>
    setPicked(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);

  return {
    selected, active, clear,
    has: (id: string) => selected.includes(id),
    all: selected.length === ids.length,
    selectAll: () => setPicked(ids),
    /** What a row does when tapped and held. While selecting, a tap selects it instead of "onPress". */
    bind: (id: string, onPress: () => void): {
      onPress: () => void; onLongPress?: () => void; accessibilityRole?: AccessibilityRole; accessibilityState?: AccessibilityState;
    } => (active
      ? {
        onPress: () => toggle(id), accessibilityRole: 'checkbox', accessibilityState: { checked: selected.includes(id) },
      }
      : { onPress, onLongPress: () => setPicked([id]) }),
  };
}

/** The tick in front of a row while selecting. */
export function SelectMark({ selection, id }: { selection: Selection; id: string }) {
  return selection.active ? <CheckMark square color="primary" on={selection.has(id)} /> : null;
}

/** Lies over the title of the screen, so the rows stay where they are. */
export function SelectHeader({ selection }: { selection: Selection }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.head, { paddingTop: insets.top + 16 }]}>
      <RoundButton icon="close" label="Stop selecting" onPress={selection.clear} />
      <Txt accessibilityLiveRegion="polite" size={20} w={800} style={styles.fill}>{selection.selected.length} selected</Txt>
      {!selection.all && <LinkButton label="Select all" onPress={selection.selectAll} />}
    </View>
  );
}

export function SelectActions({ actions }: { actions: SelectAction[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.actions, { paddingBottom: Math.max(20, insets.bottom + 8) }]}>
      {actions.map((action) => (
        <PillButton
          key={action.label} small label={action.label} kind={action.danger ? 'danger' : 'quiet'} style={styles.action}
          onPress={action.onPress}
        />
      ))}
    </View>
  );
}

/** 1 work, 3 works */
export const countOf = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Anu, Neha, Ravi and 2 more */
export const someOf = (names: string[]) =>
  names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');

const styles = StyleSheet.create({
  head: {
    position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 20, paddingBottom: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  fill: { flex: 1 },
  actions: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 12, paddingHorizontal: 20, borderTopWidth: 1,
    borderTopColor: colors.line, backgroundColor: colors.bg,
  },
  action: { flexGrow: 1 },
});
