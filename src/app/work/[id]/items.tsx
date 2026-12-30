import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm, type FormField } from '@/components/FormSheet';
import { DotsButton, PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { CheckMark } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { showDate } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addItem, deleteItem, setItemDelivered, updateItem } from '@/data/repository';
import { ITEMS_FOR_WORK, type ItemRow } from '@/data/rows';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

const FIELDS: FormField[] = [
  { key: 'name', label: 'Item', placeholder: 'Like Photo frame' },
  { key: 'date', label: 'Promised by', kind: 'date', optional: true },
];

const note = (item: ItemRow) => {
  if (item.delivered_on) return `Delivered ${showDate(item.delivered_on)}`;
  return item.promised_on ? `Promised by ${showDate(item.promised_on)}` : 'No promised date';
};

export default function Items() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const items = useLoadedRows<ItemRow>(ITEMS_FOR_WORK, [id]);
  if (!work || !items) return <Screen title="Items to deliver" />;

  const add = () => openForm({
    title: 'Add item', fields: FIELDS,
    onSave: (values) => addItem(db, id, { name: values.name, promised_on: values.date || null }),
  });
  const remove = async (item: ItemRow) => {
    if (await confirm({ title: `Delete ${item.name}?`, yes: 'Delete' })) attempt(deleteItem(db, item.id));
  };
  const edit = (item: ItemRow) => openForm({
    title: 'Edit item', fields: FIELDS, initial: { name: item.name, date: item.promised_on ?? '' },
    onSave: (values) => updateItem(db, item.id, { name: values.name, promised_on: values.date || null }),
    onDelete: () => void remove(item),
  });

  return (
    <Screen
      title="Items to deliver"
      sub={`${work.client}, ${items.filter((item) => item.delivered_on).length} of ${items.length} delivered`}
      footer={<PillButton icon="plus" label="Add item" onPress={add} />}
    >
      <Card style={styles.list}>
        {items.map((item, index) => (
          <View key={item.id} style={[styles.row, index > 0 && styles.line]}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: !!item.delivered_on }}
              accessibilityLabel={`${item.name}, ${note(item)}`}
              onPress={() => attempt(setItemDelivered(db, item.id, !item.delivered_on))} style={styles.main}
            >
              <View style={styles.fill}>
                <Txt w={700}>{item.name}</Txt>
                <Txt size={14} color="muted">{note(item)}</Txt>
              </View>
              <CheckMark square on={!!item.delivered_on} />
            </Pressable>
            <DotsButton label={`Edit ${item.name}`} onPress={() => edit(item)} />
          </View>
        ))}
        {items.length === 0 && <Txt color="muted" style={styles.none}>No items yet.</Txt>}
      </Card>
      <Txt size={14} color="muted">Tap an item once it is handed over.</Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 0, paddingLeft: 16, paddingRight: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  main: { flex: 1, minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  fill: { flex: 1 },
  none: { paddingVertical: 18 },
});
