import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { DateField } from '@/components/DateField';
import { MoneyField, TextField } from '@/components/Field';
import { confirm, openForm, reasonOf } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { LinkButton, PillButton } from '@/components/PillButton';
import { ErrorLine, Screen, Section } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { useLoadedRows, useRows } from '@/data/db';
import { addWork, addWorkType, newId } from '@/data/repository';
import {
  OPEN_EVENTS, QUOTE, sameName, splitList, toQuote, toWorkType, WORK_TYPES, type OpenEvent, type QuoteRow, type WorkType,
  type WorkTypeRow,
} from '@/data/rows';
import { bookedOn } from '@/data/totals';
import { useSettings } from '@/data/useSettings';
import { quoteTotal, type Quote } from '@/quote/types';
import { colors } from '@/theme/colors';

type DraftEvent = { key: string; name: string; isOn: boolean; date: string; place: string };

const blank = (names: string[]): DraftEvent[] =>
  names.map((name) => ({ key: newId(), name, isOn: true, date: '', place: '' }));

/** New work, in two steps. With ?quote=<id> it starts at step 2, filled in from that quote. */
export default function NewWork() {
  const { quote: quoteId } = useLocalSearchParams<{ quote?: string }>();
  const types = useLoadedRows<WorkTypeRow>(WORK_TYPES);
  const quotes = useLoadedRows<QuoteRow>(QUOTE, [quoteId ?? '']);
  if (!types || !quotes) return null;
  return <Form types={types.map(toWorkType)} quote={quotes[0] && toQuote(quotes[0])} />;
}

function Form({ types, quote }: { types: WorkType[]; quote?: Quote }) {
  const db = useSQLiteContext();
  const { extraFields } = useSettings();
  const booked = useRows<OpenEvent>(OPEN_EVENTS);
  const [step, setStep] = useState(quote ? 2 : 1);
  const [typeId, setTypeId] = useState(quote?.typeId ?? types[0]?.id ?? '');
  const [client, setClient] = useState(quote?.client ?? '');
  const [phone, setPhone] = useState(quote?.phone ?? '');
  const [budget, setBudget] = useState(quote ? quoteTotal(quote) : 0);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [events, setEvents] = useState<DraftEvent[]>(() =>
    blank(quote ? quote.events.filter((event) => event.isOn).map((event) => event.name) : types[0]?.events.map((e) => e.name) ?? []));
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The type of a quote may have been removed since. The quote still has its name and icon.
  const saved = types.find((type) => type.id === typeId);
  const type = saved ?? (quote?.typeId === typeId
    ? { id: quote.typeId, name: quote.typeName, iconKey: quote.iconKey, items: quote.items.filter((i) => i.isOn).map((i) => i.name) }
    : undefined);

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setTouched(true);
    setError('');
  };
  const setEvent = (key: string, change: Partial<DraftEvent>) =>
    edit(setEvents)(events.map((event) => (event.key === key ? { ...event, ...change } : event)));

  const letGo = usePreventRemove(step === 2 || touched, ({ repeat }) => {
    if (step === 2) {
      setError('');
      setStep(1);
      return;
    }
    void confirm({ title: 'Close this form?', message: 'What you typed will be lost.', yes: 'Close', no: 'Keep editing' })
      .then((yes) => {
        if (!yes) return;
        setTouched(false);
        repeat();
      });
  });

  const pickType = async (next: { id: string; events: { name: string }[] }) => {
    if (next.id === typeId) return;
    if (events.some((event) => event.date || event.place.trim())) {
      const yes = await confirm({
        title: 'Change the work type?', message: 'The dates and places you typed will be cleared.', yes: 'Change',
      });
      if (!yes) return;
    }
    setTypeId(next.id);
    setEvents(blank(next.events.map((event) => event.name)));
  };
  const addType = () => openForm({
    title: 'Add work type',
    fields: [
      { key: 'name', label: 'Type name', placeholder: 'Like House warming' },
      { key: 'events', label: 'Events, separated by commas', placeholder: 'Ceremony, Family photos', optional: true },
    ],
    onSave: async (values) => {
      const names = splitList(values.events ?? '');
      setTypeId(await addWorkType(db, values.name, names));
      setEvents(blank(names));
    },
  });

  const toEvents = () => {
    if (!type) return setError('Pick a work type first.');
    if (!client.trim()) return setError('Add the client name first.');
    setError('');
    setStep(2);
  };
  const ownEvent = () => openForm({
    title: 'Add own event', fields: [{ key: 'name', label: 'Event name', placeholder: 'Like Haldi' }],
    onSave: ({ name }) => {
      if (events.some((event) => sameName(event.name, name))) throw new Error(`${name.trim()} is already there.`);
      edit(setEvents)([...events, ...blank([name.trim()])]);
    },
  });
  const samePlace = () => {
    const place = events.find((event) => event.isOn && event.place.trim())?.place;
    if (!place) return setError('Type a place in one event first.');
    edit(setEvents)(events.map((event) => ({ ...event, place })));
  };

  const save = async () => {
    if (!type) return setError('Pick a work type first.');
    if (!client.trim()) return setError('Go back and add the client name first.');
    const on = events.filter((event) => event.isOn);
    if (on.length === 0) return setError('Switch on at least one event.');
    const missing = on.find((event) => !event.date || !event.place.trim());
    if (missing) {
      const what = [!missing.date && 'date', !missing.place.trim() && 'place'].filter(Boolean).join(' and ');
      return setError(`Add a ${what} for ${missing.name}.`);
    }
    setBusy(true);
    try {
      const id = await addWork(db, {
        typeId: type.id, typeName: type.name, iconKey: type.iconKey, client, phone, budget, events: on, items: type.items,
        extraValues: Object.fromEntries(
          extraFields.map((name) => [name, (extra[name] ?? '').trim()]).filter(([, value]) => value)),
        quoteId: quote?.id,
      });
      setStep(0);
      setTouched(false);
      letGo();
      router.replace({ pathname: '/work/[id]', params: { id } });
    } catch (problem) {
      setError(reasonOf(problem));
      setBusy(false);
    }
  };

  if (step === 0) return null;
  if (step === 1) {
    return (
      <Screen
        title="New work" sub="Step 1 of 2, type and client"
        footer={<PillButton label="Next, add events" onPress={toEvents} />}
      >
        <Section title="Work type" />
        <View style={styles.tiles}>
          {types.map((entry) => {
            const on = entry.id === typeId;
            return (
              <Pressable
                key={entry.id} accessibilityRole="button" accessibilityState={{ selected: on }}
                onPress={() => void pickType(entry)} style={[styles.tile, on && styles.tileOn]}
              >
                <Icon name={entry.iconKey} size={24} color={on ? 'onPrimary' : 'ink'} />
                <Txt size={14} line={18} w={700} color={on ? 'onPrimary' : 'ink'} style={styles.center}>{entry.name}</Txt>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" onPress={addType} style={[styles.tile, styles.addTile]}>
            <Icon name="plus" size={24} color="primary" />
            <Txt size={14} line={18} w={700} color="primary">Add type</Txt>
          </Pressable>
        </View>
        <TextField
          label="Client name" value={client} onChangeText={edit(setClient)} placeholder="Name of the client" autoCapitalize="words"
        />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label="Phone" value={phone} onChangeText={edit(setPhone)} placeholder="Optional" keyboardType="phone-pad" />
          </View>
          <View style={styles.half}><MoneyField label="Budget (₹)" value={budget} onChange={edit(setBudget)} /></View>
        </View>
        {extraFields.map((name) => (
          <TextField
            key={name} label={name} value={extra[name] ?? ''} placeholder="Optional"
            onChangeText={(value) => edit(setExtra)({ ...extra, [name]: value })}
          />
        ))}
        <ErrorLine text={error} />
      </Screen>
    );
  }

  return (
    <Screen
      title="Events" sub={`Step 2 of 2, ${type?.name ?? ''} for ${client.trim()}`}
      footer={
        <View style={styles.footer}>
          <ErrorLine text={error} />
          <PillButton label="Save work" disabled={busy} onPress={() => void save()} />
        </View>
      }
    >
      {events.map((event) => (
        <Card key={event.key} style={styles.event}>
          <View style={styles.between}>
            <Txt w={700} style={styles.half}>{event.name}</Txt>
            <Toggle on={event.isOn} label={`Include ${event.name}`} onPress={() => setEvent(event.key, { isOn: !event.isOn })} />
          </View>
          {event.isOn && (
            <View style={styles.pair}>
              <View style={styles.half}>
                <DateField label="Date" value={event.date} onChange={(date) => setEvent(event.key, { date })} />
              </View>
              <View style={styles.half}>
                <TextField
                  label="Place" value={event.place} placeholder="Hall, church, city" autoCapitalize="words"
                  onChangeText={(place) => setEvent(event.key, { place })}
                />
              </View>
            </View>
          )}
          {event.isOn && <ErrorLine text={bookedOn(booked, event.date) ?? ''} />}
        </Card>
      ))}
      <View style={styles.between}>
        <LinkButton label="+ Own event" onPress={ownEvent} />
        <LinkButton label="Same place for all" onPress={samePlace} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1, flexBasis: '30%', maxWidth: '32%', minHeight: 88, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16,
    borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  tileOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  addTile: { borderStyle: 'dashed', borderColor: colors.edge, backgroundColor: 'transparent' },
  center: { textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  event: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  footer: { gap: 10 },
});
