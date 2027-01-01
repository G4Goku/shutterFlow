import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm, type FormField } from '@/components/FormSheet';
import { DotsButton, PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { countOf, SelectMark, someOf, useSelection, type SelectAction } from '@/components/Selection';
import { CheckMark } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { CREW_ITEMS_FOR_WORK, type CrewItemPay } from '@/data/crewPay';
import { deliveryNote } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import { addItem, deleteItem, deleteRows, setItemsDelivered, updateItem } from '@/data/repository';
import { ITEMS_FOR_WORK, type ItemRow } from '@/data/rows';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

const FIELDS: FormField[] = [
  { key: 'name', label: 'Item', placeholder: 'Like Photo frame' },
  { key: 'date', label: 'Promised by', kind: 'date', optional: true },
];

export default function Items() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const items = useLoadedRows<ItemRow>(ITEMS_FOR_WORK, [id]);
  const crew = useRows<CrewItemPay>(CREW_ITEMS_FOR_WORK, [id]);
  const selection = useSelection((items ?? []).map((item) => item.id));
  if (!work || !items) return <Screen title="Items to deliver" />;

  const peopleOf = (list: ItemRow[]) =>
    [...new Set(crew.filter((line) => list.some((item) => item.id === line.item_id)).map((line) => line.person))];
  const note = (item: ItemRow) => [...peopleOf([item]), deliveryNote(item)].join(', ');

  const add = () => openForm({
    title: 'Add item', fields: FIELDS,
    onSave: (values) => addItem(db, id, { name: values.name, promised_on: values.date || null }),
  });
  const remove = async (item: ItemRow) => {
    const people = peopleOf([item]);
    const yes = await confirm({
      title: `Delete ${item.name}?`,
      message: people.length > 0 ? `${someOf(people)} delivers it. The pay for this item is removed too.` : undefined,
      yes: 'Delete',
    });
    if (yes) attempt(deleteItem(db, item.id));
  };
  const edit = (item: ItemRow) => openForm({
    title: 'Edit item', fields: FIELDS, initial: { name: item.name, date: item.promised_on ?? '' },
    onSave: (values) => updateItem(db, item.id, { name: values.name, promised_on: values.date || null }),
    onDelete: () => void remove(item),
  });

  const picked = items.filter((item) => selection.has(item.id));
  const mark = (delivered: boolean) => {
    attempt(setItemsDelivered(db, selection.selected, delivered));
    selection.clear();
  };
  const removePicked = async () => {
    const people = peopleOf(picked);
    const yes = await confirm({
      title: `Delete ${countOf(picked.length, 'item')}?`,
      message: `${someOf(picked.map((item) => item.name))}.`
        + (people.length > 0 ? ` Given to ${someOf(people)}. The pay for these items is removed too.` : ''),
      yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'items', picked.map((item) => item.id)));
  };
  const actions: SelectAction[] = [
    ...(picked.some((item) => !item.delivered_on) ? [{ label: 'Delivered', onPress: () => mark(true) }] : []),
    ...(picked.some((item) => item.delivered_on) ? [{ label: 'Not delivered', onPress: () => mark(false) }] : []),
    { label: 'Delete', danger: true, onPress: () => void removePicked() },
  ];

  return (
    <Screen
      title="Items to deliver" selection={selection} actions={actions}
      sub={`${work.client}, ${items.filter((item) => item.delivered_on).length} of ${items.length} delivered`}
      footer={<PillButton icon="plus" label="Add item" onPress={add} />}
    >
      <Card style={styles.list}>
        {items.map((item, index) => (
          <View key={item.id} style={[styles.row, index > 0 && styles.line]}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: !!item.delivered_on }}
              accessibilityLabel={`${item.name}, ${note(item)}`}
              style={styles.main}
              {...selection.bind(item.id, () => attempt(setItemsDelivered(db, [item.id], !item.delivered_on)))}
            >
              <SelectMark selection={selection} id={item.id} />
              <View style={styles.fill}>
                <Txt w={700}>{item.name}</Txt>
                <Txt size={14} color="muted">{note(item)}</Txt>
              </View>
              {(!selection.active || !!item.delivered_on) && <CheckMark square on={!!item.delivered_on} />}
            </Pressable>
            {!selection.active && <DotsButton label={`Edit ${item.name}`} onPress={() => edit(item)} />}
          </View>
        ))}
        {items.length === 0 && <Txt color="muted" style={styles.none}>No items yet.</Txt>}
      </Card>
      <Txt size={14} color="muted" line={20}>
        Tap an item once it is handed over. Press and hold to select more than one.
      </Txt>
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
