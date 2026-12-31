import { useNavigation } from 'expo-router';
import { useEffect, type ReactElement, type ReactNode } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BAR_SPACE, TabTitle } from './Screen';
import { SelectActions, SelectHeader, type SelectAction, type Selection } from './Selection';

type Props<T> = {
  title: string; sub?: string; right?: ReactNode; children?: ReactNode; rows: T[]; draw: (row: T) => ReactElement; empty: ReactElement;
  hint?: ReactElement; selection: Selection; actions: SelectAction[];
};

/** A tab that is one long list: Works and Quotes. The children go between the title and the rows. */
export function TabList<T extends { id: string }>({
  title, sub, right, children, rows, draw, empty, hint, selection, actions,
}: Props<T>) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { active } = selection;
  // The actions take the place of the bottom bar.
  useEffect(() => navigation.setOptions({ tabBarStyle: active ? { display: 'none' } : undefined }), [navigation, active]);

  return (
    <View style={styles.fill}>
      <FlatList
        style={styles.fill}
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => draw(item)}
        ItemSeparatorComponent={Gap}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 24 + BAR_SPACE + insets.bottom,
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <TabTitle title={title} sub={sub} right={right} />
            {/* Still in effect while selecting, but locked, so the list does not change or jump. */}
            <View style={[styles.parts, active && styles.locked]}>{children}</View>
          </View>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={hint}
        ListFooterComponentStyle={styles.hint}
      />
      {active && <SelectHeader selection={selection} />}
      {active && <SelectActions actions={actions} />}
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: 16, paddingBottom: 16 },
  parts: { gap: 16 },
  locked: { opacity: 0.4, pointerEvents: 'none' },
  gap: { height: 10 },
  hint: { paddingTop: 16 },
});
