import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { MoneyBox } from '@/components/Field';
import { attempt, confirm, openForm } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { LinkButton, PillButton } from '@/components/PillButton';
import { AddChip, RemovableChip } from '@/components/RemovableChip';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useRows } from '@/data/db';
import {
  addWorkType, changeTypeEvents, changeTypeItems, changeTypeQuoteItems, deleteWorkType, newEvent, updateWorkType,
} from '@/data/repository';
import { sameName, splitList, toWorkType, WORK_TYPES, type WorkType, type WorkTypeRow } from '@/data/rows';
import { rupees, toAmount } from '@/data/totals';
import type { QuoteEvent, QuoteItem } from '@/quote/types';
import { colors } from '@/theme/colors';

/** Opened from Settings. */
export default function Types() {
  const db = useSQLiteContext();
  const types = useRows<WorkTypeRow>(WORK_TYPES).map(toWorkType);
  const [opened, setOpened] = useState('');

  const add = () => openForm({
    title: 'Add work type',
    fields: [
      { key: 'name', label: 'Type name', placeholder: 'Like House warming' },
      { key: 'events', label: 'Events, separated by commas', placeholder: 'Ceremony, Family photos', optional: true },
    ],
    onSave: async (values) => setOpened(await addWorkType(db, values.name, splitList(values.events ?? ''))),
  });

  return (
    <Screen title="Work types" right={<PillButton small kind="quiet" label="+ Add type" onPress={add} />}>
      <Txt size={14} color="muted" line={20}>Each type has its own events and items. A new work starts with them.</Txt>
      {types.map((type) => {
        const open = opened === type.id;
        return (
          <Card key={type.id} style={styles.card}>
            <Pressable
              accessibilityRole="button" accessibilityState={{ expanded: open }}
              onPress={() => setOpened(open ? '' : type.id)} style={styles.head}
            >
              <View style={[styles.icon, open && styles.iconOn]}>
                <Icon name={type.iconKey} color={open ? 'onPrimary' : 'primary'} />
              </View>
              <View style={styles.fill}>
                <Txt w={700}>{type.name}</Txt>
                <Txt size={14} color="muted">
                  {type.events.length} {type.events.length === 1 ? 'event' : 'events'}, {type.items.length}{' '}
                  {type.items.length === 1 ? 'item' : 'items'}
                </Txt>
              </View>
              <View style={open && styles.turned}><Icon name="next" size={20} /></View>
            </Pressable>
            {open && <TypeDetails type={type} />}
          </Card>
        );
      })}
    </Screen>
  );
}

function TypeDetails({ type }: { type: WorkType }) {
  const db = useSQLiteContext();
  const events = (change: (list: QuoteEvent[]) => QuoteEvent[]) => changeTypeEvents(db, type.id, change);
  const quoteItems = (change: (list: QuoteItem[]) => QuoteItem[]) => changeTypeQuoteItems(db, type.id, change);
  const setEvent = (name: string, next: Partial<QuoteEvent>) =>
    events((list) => list.map((event) => (event.name === name ? { ...event, ...next } : event)));

  const askName = (title: string, placeholder: string, onSave: (name: string) => Promise<unknown>) => openForm({
    title, fields: [{ key: 'name', label: 'Name', placeholder }], onSave: (values) => onSave(values.name.trim()),
  });

  const editEvent = (event: QuoteEvent) => openForm({
    title: `Edit ${event.name}`,
    fields: [
      { key: 'name', label: 'Event name' },
      { key: 'crew', label: 'Who works, separated by commas', placeholder: 'One Traditional Photographer', optional: true },
    ],
    initial: { name: event.name, crew: event.crewLines.join(', ') },
    onSave: (values) => setEvent(event.name, { name: values.name.trim(), crewLines: splitList(values.crew) }),
  });

  const editQuoteItem = (item?: QuoteItem) => openForm({
    title: item ? 'Edit item' : 'Add to the quote',
    fields: [
      { key: 'name', label: 'Item', placeholder: 'Like Drone video' },
      { key: 'price', label: 'Price (₹), empty if included', kind: 'money', optional: true },
    ],
    initial: item && { name: item.name, price: item.price ? String(item.price) : '' },
    onSave: (values) => {
      const next = { name: values.name.trim(), price: toAmount(values.price ?? ''), isOn: true };
      return quoteItems((list) => (item ? list.map((old) => (sameName(old.name, item.name) ? next : old)) : [...list, next]));
    },
  });

  const remove = async () => {
    const yes = await confirm({
      title: `Delete ${type.name}?`, message: 'Works and quotes already made with it stay as they are.', yes: 'Delete',
    });
    if (yes) attempt(deleteWorkType(db, type.id));
  };
  const editType = () => openForm({
    title: 'Edit type',
    fields: [
      { key: 'name', label: 'Type name' },
      { key: 'heading', label: 'Heading on the PDF', placeholder: 'Like Bride side', optional: true },
      { key: 'note', label: 'Complimentary line', placeholder: 'Leave empty to hide it', optional: true },
    ],
    initial: { name: type.name, heading: type.pdfHeading, note: type.quoteNote },
    onSave: (values) => updateWorkType(db, type.id, {
      name: values.name, pdfHeading: values.heading, quoteNote: values.note,
    }),
    onDelete: () => void remove(), deleteLabel: 'Delete type',
  });

  return (
    <View style={styles.details}>
      <Txt size={14} w={700}>Events</Txt>
      <View style={styles.chips}>
        {type.events.map((event) => (
          <RemovableChip
            key={event.name} label={event.name} onPress={() => editEvent(event)}
            onRemove={() => attempt(events((list) => list.filter((old) => old.name !== event.name)))}
          />
        ))}
        <AddChip
          label="+ Event"
          onPress={() => askName(`Add event to ${type.name}`, 'Event name', (name) => events((list) => [...list, newEvent(name)]))}
        />
      </View>

      {type.events.length > 0 && <Txt size={14} w={700}>Quote price and crew for each event</Txt>}
      {type.events.map((event) => (
        <View key={event.name} style={styles.price}>
          <Pressable accessibilityRole="button" onPress={() => editEvent(event)} style={styles.crew}>
            <Txt size={15}>{event.name}</Txt>
            <Txt size={13} color="muted">
              {event.crewLines.join(', ') || 'No crew lines'} <Txt size={13} w={700} color="primary">Edit</Txt>
            </Txt>
          </Pressable>
          <MoneyBox
            label={`Quote price of ${event.name}`} value={event.price}
            onChange={(price) => attempt(setEvent(event.name, { price }))}
          />
        </View>
      ))}

      <Txt size={14} w={700}>Items to deliver</Txt>
      <View style={styles.chips}>
        {type.items.map((item) => (
          <RemovableChip
            key={item} label={item}
            onRemove={() => attempt(changeTypeItems(db, type.id, (list) => list.filter((old) => old !== item)))}
          />
        ))}
        <AddChip
          label="+ Item"
          onPress={() => askName(`Add item to ${type.name}`, 'Item name', (name) => changeTypeItems(db, type.id, (list) => [...list, name]))}
        />
      </View>

      <Txt size={14} w={700}>Included in the quote</Txt>
      <View style={styles.chips}>
        {type.quoteItems.map((item) => (
          <RemovableChip
            key={item.name} label={item.price ? `${item.name}, ${rupees(item.price)}` : item.name}
            onPress={() => editQuoteItem(item)}
            onRemove={() => attempt(quoteItems((list) => list.filter((old) => old.name !== item.name)))}
          />
        ))}
        <AddChip label="+ Quote item" onPress={() => editQuoteItem()} />
      </View>
      <LinkButton center label="Edit or delete this type" onPress={editType} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 0 },
  head: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  icon: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  iconOn: { backgroundColor: colors.primary },
  fill: { flex: 1 },
  turned: { transform: [{ rotate: '90deg' }] },
  details: { gap: 10, paddingTop: 4, paddingBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  crew: { flex: 1, minHeight: 48, justifyContent: 'center' },
});
