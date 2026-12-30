import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Choices } from '@/components/ChoicePill';
import { MoneyBox, MoneyField, TextField } from '@/components/Field';
import { attempt, confirm, openForm, openMenu, reasonOf, type FormField } from '@/components/FormSheet';
import { LinkButton, PillButton, RoundButton } from '@/components/PillButton';
import { ErrorLine, Screen, Section, TotalFooter } from '@/components/Screen';
import { CheckMark, Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { useLoadedRows } from '@/data/db';
import { copyQuote, deleteQuote, newId, saveQuote, setQuotesSent } from '@/data/repository';
import {
  QUOTE, quoteFromType, sameName, splitList, toQuote, toWorkType, WORK_TYPES, type QuoteRow, type WorkType, type WorkTypeRow,
} from '@/data/rows';
import { rupees, toAmount } from '@/data/totals';
import { quoteTotal, type Quote, type QuoteEvent, type QuoteItem } from '@/quote/types';
import { colors } from '@/theme/colors';

const STATUS = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted' };
const ONE = 'One Traditional Photographer';

/** Makes or edits a quote. /quote/new starts an empty one, saved with the first change. */
export default function EditQuote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const types = useLoadedRows<WorkTypeRow>(WORK_TYPES);
  const rows = useLoadedRows<QuoteRow>(QUOTE, [id]);
  if (!types || !rows || (id !== 'new' && !rows[0])) return <Screen title="Quote" />;
  return <Form key={id} types={types.map(toWorkType)} saved={rows[0] && toQuote(rows[0])} />;
}

const emptyQuote = (type: WorkType): Quote => ({
  id: newId(), ...quoteFromType(type), client: '', phone: null, discount: 0, status: 'draft',
  createdAt: new Date().toISOString(), workId: null,
});

function Form({ types, saved }: { types: WorkType[]; saved?: Quote }) {
  const db = useSQLiteContext();
  const [quote, setQuote] = useState(() => saved ?? emptyQuote(types[0]));
  const [isSaved, setIsSaved] = useState(!!saved);
  // A quote saved before may already have its own prices, so changing its type asks first.
  const [changedList, setChangedList] = useState(!!saved);
  const [error, setError] = useState('');
  // Status and linked work can change on the preview, so they are read live.
  const live = useLoadedRows<QuoteRow>(QUOTE, [quote.id])?.[0];
  const status = live?.status ?? quote.status;

  const change = (next: Partial<Quote>) => {
    const changed = { ...quote, ...next };
    setError('');
    setQuote(changed);
    setIsSaved(true);
    attempt(saveQuote(db, changed));
  };
  const setEvents = (events: QuoteEvent[]) => {
    setChangedList(true);
    change({ events });
  };
  const setItems = (items: QuoteItem[]) => {
    setChangedList(true);
    change({ items });
  };
  const setEvent = (index: number, next: Partial<QuoteEvent>) =>
    setEvents(quote.events.map((event, i) => (i === index ? { ...event, ...next } : event)));
  const setItem = (index: number, next: Partial<QuoteItem>) =>
    setItems(quote.items.map((item, i) => (i === index ? { ...item, ...next } : item)));

  const pickType = async (name: string) => {
    const type = types.find((entry) => entry.name === name);
    if (!type || type.id === quote.typeId) return;
    if (changedList) {
      const yes = await confirm({
        title: `Change to ${type.name}?`, message: 'The events, items and prices you changed are replaced.', yes: 'Change',
      });
      if (!yes) return;
    }
    setChangedList(false);
    change(quoteFromType(type));
  };

  const checkName = (list: { name: string }[], name: string, except = -1) => {
    if (list.some((entry, i) => i !== except && sameName(entry.name, name))) throw new Error(`${name.trim()} is already there.`);
  };
  const crewField: FormField = { key: 'crew', label: 'Who works, separated by commas', placeholder: ONE, optional: true };
  const addEvent = () => openForm({
    title: 'Add event',
    fields: [
      { key: 'name', label: 'Event name', placeholder: 'Like Haldi' }, crewField,
      { key: 'price', label: 'Price (₹)', kind: 'money', optional: true },
    ],
    initial: { crew: ONE },
    onSave: ({ name, crew, price }) => {
      checkName(quote.events, name);
      setEvents([...quote.events, { name: name.trim(), crewLines: splitList(crew), price: toAmount(price ?? ''), isOn: true }]);
    },
  });
  const editEvent = (event: QuoteEvent, index: number) => openForm({
    title: `Edit ${event.name}`, fields: [{ key: 'name', label: 'Event name' }, crewField],
    initial: { name: event.name, crew: event.crewLines.join(', ') },
    onSave: ({ name, crew }) => {
      checkName(quote.events, name, index);
      setEvent(index, { name: name.trim(), crewLines: splitList(crew) });
    },
    onDelete: () => setEvents(quote.events.filter((_, i) => i !== index)), deleteLabel: 'Remove from this quote',
  });
  const addItem = () => openForm({
    title: 'Add item',
    fields: [
      { key: 'name', label: 'Item', placeholder: 'Like Drone video' },
      { key: 'price', label: 'Price (₹), empty if included', kind: 'money', optional: true },
    ],
    onSave: ({ name, price }) => {
      checkName(quote.items, name);
      setItems([...quote.items, { name: name.trim(), price: toAmount(price ?? ''), isOn: true }]);
    },
  });

  const preview = async () => {
    if (!quote.client.trim()) return setError('Add the client name first.');
    if (!quote.events.some((event) => event.isOn)) return setError('Switch on at least one event.');
    try {
      await saveQuote(db, quote);
      router.push({ pathname: '/quote/[id]/preview', params: { id: quote.id } });
    } catch (problem) {
      setError(reasonOf(problem));
    }
  };

  const copy = async () => {
    const id = await copyQuote(db, quote.id);
    router.replace({ pathname: '/quote/[id]', params: { id } });
  };
  const remove = async () => {
    const yes = await confirm({
      title: 'Delete this quote?',
      message: live?.work_id ? 'The work made from it stays.' : 'This cannot be undone.', yes: 'Delete',
    });
    if (!yes) return;
    router.back();
    attempt(deleteQuote(db, quote.id));
  };
  const menu = () => openMenu(quote.client.trim() || 'Quote', [
    { label: 'Make a copy', onPress: () => attempt(copy()) },
    ...(status === 'accepted' ? [] : [{
      label: status === 'sent' ? 'Mark as draft' : 'Mark as sent',
      onPress: () => attempt(setQuotesSent(db, [quote.id], status !== 'sent')),
    }]),
    { label: 'Delete quote', danger: true, onPress: () => void remove() },
  ]);

  // A type removed later still shows, as this quote keeps its own copy.
  const typeNames = types.map((type) => type.name);
  const typeName = types.find((type) => type.id === quote.typeId)?.name ?? quote.typeName;

  return (
    <Screen
      title="Quote" sub={`${typeName}, ${STATUS[status]}`}
      right={isSaved && <RoundButton icon="dots" label="More" onPress={menu} />}
      footer={
        <View style={styles.footer}>
          <ErrorLine text={error} />
          <TotalFooter label="Package total" total={rupees(quoteTotal(quote))}>
            <PillButton label="Preview PDF" onPress={() => void preview()} />
          </TotalFooter>
        </View>
      }
    >
      <TextField
        label="Client name" value={quote.client} placeholder="Name of the client" autoCapitalize="words"
        onChangeText={(client) => change({ client })}
      />
      <Section title="Work type" />
      <Choices
        options={typeNames.includes(typeName) ? typeNames : [...typeNames, typeName]} value={typeName}
        onPick={(name) => void pickType(name)}
      />
      <TextField
        label="Heading on the PDF" value={quote.pdfHeading} placeholder="Like Bride side"
        onChangeText={(pdfHeading) => change({ pdfHeading })}
      />

      <Section title="Events" right={<LinkButton label="+ Event" onPress={addEvent} />} />
      {quote.events.map((event, index) => (
        <Card key={event.name} style={styles.event}>
          <View style={styles.row}>
            <Txt w={700} style={styles.fill}>{event.name}</Txt>
            <Toggle on={event.isOn} label={`Include ${event.name}`} onPress={() => setEvent(index, { isOn: !event.isOn })} />
          </View>
          {event.isOn && (
            <View style={styles.row}>
              <Pressable accessibilityRole="button" onPress={() => editEvent(event, index)} style={styles.crew}>
                <Txt size={14} color="muted">
                  {event.crewLines.join(', ') || 'No crew lines'} <Txt size={14} w={700} color="primary">Edit</Txt>
                </Txt>
              </Pressable>
              <MoneyBox label={`Price of ${event.name}`} value={event.price} onChange={(price) => setEvent(index, { price })} />
            </View>
          )}
        </Card>
      ))}

      <Section title="Included in the package" right={<LinkButton label="+ Item" onPress={addItem} />} />
      {quote.items.length > 0 && (
        <Card style={styles.items}>
          {quote.items.map((item, index) => (
            <View key={item.name} style={[styles.item, index > 0 && styles.line]}>
              <Pressable
                accessibilityRole="checkbox" accessibilityState={{ checked: item.isOn }} accessibilityLabel={item.name}
                onPress={() => setItem(index, { isOn: !item.isOn })} style={styles.check}
              >
                <CheckMark square on={item.isOn} />
                <Txt size={15} w={600} style={styles.fill}>{item.name}</Txt>
              </Pressable>
              <MoneyBox label={`Price of ${item.name}`} value={item.price} onChange={(price) => setItem(index, { price })} />
            </View>
          ))}
        </Card>
      )}
      <TextField
        label="Complimentary line" value={quote.note} placeholder="Leave empty to hide it"
        onChangeText={(note) => change({ note })}
      />
      <MoneyField label="Discount (₹)" value={quote.discount} onChange={(discount) => change({ discount })} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8 },
  event: { gap: 6, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  crew: { flex: 1, minHeight: 48, justifyContent: 'center' },
  items: { paddingVertical: 0 },
  item: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  check: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
