import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { ChoicePill, Choices } from '@/components/ChoicePill';
import { MoneyBox, TextField } from '@/components/Field';
import { attempt, confirm, openForm, reasonOf } from '@/components/FormSheet';
import { LinkButton, PillButton } from '@/components/PillButton';
import { AddChip } from '@/components/RemovableChip';
import { ErrorLine, Screen, Section, TotalFooter } from '@/components/Screen';
import { countOf } from '@/components/Selection';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import {
  CREW_EVENTS_FOR_WORK, CREW_ITEMS_FOR_WORK, CREW_PAY_FOR_WORK, type CrewEventPay, type CrewItemPay, type CrewPay,
} from '@/data/crewPay';
import { deliveryNote, showDate } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addCrew, addItem, changeSettingList, deleteCrew, updateCrew } from '@/data/repository';
import {
  EVENTS_FOR_WORK, ITEMS_FOR_WORK, PEOPLE, rolesOf, sameName, type EventRow, type ItemRow, type PersonRow, type WorkRow,
} from '@/data/rows';
import { rupees } from '@/data/totals';
import { useSettings } from '@/data/useSettings';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

/**
 * Adds a person to a work, or with ?crew=<id> changes what they do and their pay.
 * Some work at the events, some only deliver items like the album, and some do both.
 */
export default function CrewEdit() {
  const { crew: crewId } = useLocalSearchParams<{ crew?: string }>();
  const { id, work } = useWork();
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const events = useLoadedRows<EventRow>(EVENTS_FOR_WORK, [id]);
  const items = useLoadedRows<ItemRow>(ITEMS_FOR_WORK, [id]);
  const eventLines = useLoadedRows<CrewEventPay>(CREW_EVENTS_FOR_WORK, [id]);
  const itemLines = useLoadedRows<CrewItemPay>(CREW_ITEMS_FOR_WORK, [id]);
  const people = useLoadedRows<PersonRow>(PEOPLE);
  const { roles } = useSettings();
  if (!work || !crew || !events || !items || !eventLines || !itemLines || !people
    || (crewId && !crew.some((entry) => entry.id === crewId))) {
    return <Screen title={crewId ? 'Work and pay' : 'Add person'} />;
  }
  return (
    <Form
      work={work} events={events} items={items} roles={roles} person={crew.find((entry) => entry.id === crewId)}
      lines={[
        ...eventLines.filter((line) => line.crew_work_id === crewId).map((line) => ({ id: line.event_id, pay: line.pay })),
        ...itemLines.filter((line) => line.crew_work_id === crewId).map((line) => ({ id: line.item_id, pay: line.pay })),
      ]}
      people={people.filter((entry) => !crew.some((there) => there.person_id === entry.id))}
    />
  );
}

type Props = {
  work: WorkRow; events: EventRow[]; items: ItemRow[]; roles: string[]; person?: CrewPay; people: PersonRow[];
  /** The events and items they have now. */
  lines: { id: string; pay: number }[];
};

function Form({ work, events, items, roles, person, lines, people }: Props) {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [picked, setPicked] = useState(() => rolesOf(person?.role ?? '', roles));
  // By the id of the event or item.
  const [pay, setPay] = useState<Record<string, Entry>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, { on: true, amount: line.pay }])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // A role removed in Settings still shows for who has it.
  const shownRoles = [...roles, ...picked.filter((role) => !roles.includes(role))];
  const worked = events.filter((event) => pay[event.id]?.on);
  const delivers = items.filter((item) => pay[item.id]?.on);
  const total = [...worked, ...delivers].reduce((sum, { id }) => sum + pay[id].amount, 0);
  const parts = [
    worked.length > 0 && countOf(worked.length, 'event'), delivers.length > 0 && countOf(delivers.length, 'item'),
  ].filter(Boolean);
  const setLine = (id: string, change: Partial<Entry>) => {
    setError('');
    setPay((old) => ({ ...old, [id]: { ...(old[id] ?? { on: false, amount: 0 }), ...change } }));
  };

  const toggleRole = (role: string) => {
    setError('');
    setPicked((old) => (old.includes(role) ? old.filter((other) => other !== role) : [...old, role]));
  };
  const addRole = () => openForm({
    title: 'Add role', fields: [{ key: 'name', label: 'Name', placeholder: 'Like Drone' }],
    onSave: async (values) => {
      await changeSettingList(db, 'roles', (list) => [...list, values.name]);
      toggleRole(values.name.trim());
    },
  });
  const newItem = () => openForm({
    title: 'Add item',
    fields: [
      { key: 'name', label: 'Item', placeholder: 'Like Wedding album' },
      { key: 'date', label: 'Promised by', kind: 'date', optional: true },
    ],
    onSave: async (values) => {
      setLine(await addItem(db, work.id, { name: values.name, promised_on: values.date || null }), { on: true });
    },
  });
  const pickPerson = (who: string) => {
    const saved = people.find((entry) => entry.name === who);
    setError('');
    setName(who);
    setPhone(saved?.phone ?? '');
    if (saved?.role) setPicked(rolesOf(saved.role, roles));
  };

  const save = async () => {
    if (!person && !name.trim()) return setError('Add the name first.');
    if (picked.length === 0) return setError('Pick a role first.');
    if (worked.length + delivers.length === 0) return setError('Switch on an event they work or an item they deliver.');
    const missing = worked.find((event) => !pay[event.id].amount);
    if (missing) return setError(`Add the pay for ${missing.name}.`);
    if (person && total < person.paid) {
      return setError(`${rupees(person.paid)} is already paid. The total cannot be less.`);
    }
    const input = {
      role: shownRoles.filter((role) => picked.includes(role)).join(', '),
      pay: worked.map(({ id }) => ({ eventId: id, pay: pay[id].amount })),
      items: delivers.map(({ id }) => ({ itemId: id, pay: pay[id].amount })),
    };
    setBusy(true);
    try {
      if (person) await updateCrew(db, person.id, input);
      else await addCrew(db, work.id, { ...input, name, phone });
      router.back();
    } catch (problem) {
      setError(reasonOf(problem));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!person) return;
    const yes = await confirm({
      title: `Remove ${person.name} from this work?`,
      message: person.paid
        ? `What they do here, their pay and the ${rupees(person.paid)} already paid are deleted from this work.`
        : 'What they do here and their pay are deleted from this work.',
      yes: 'Remove',
    });
    if (!yes) return;
    router.back();
    attempt(deleteCrew(db, person.id));
  };

  return (
    <Screen
      title={person?.name ?? 'Add person'} sub={person ? `Work and pay, ${work.client}` : work.client}
      footer={
        <View style={styles.footer}>
          <ErrorLine text={error} />
          <TotalFooter label={parts.length > 0 ? `Total for ${parts.join(', ')}` : 'Total'} total={rupees(total)}>
            <PillButton label="Save" disabled={busy} style={styles.save} onPress={() => void save()} />
          </TotalFooter>
        </View>
      }
    >
      {!person && (
        <>
          {people.length > 0 && (
            <>
              <Section title="Saved people" />
              <Choices
                options={people.map((entry) => entry.name)} onPick={pickPerson}
                value={people.find((entry) => sameName(entry.name, name))?.name ?? ''}
              />
            </>
          )}
          <TextField
            label="Name" value={name} placeholder="Name of the person" autoCapitalize="words"
            onChangeText={(text) => {
              setError('');
              setName(text);
            }}
          />
          <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="Optional" keyboardType="phone-pad" />
        </>
      )}
      <Section title="Role" />
      <View style={styles.roles}>
        {shownRoles.map((role) => (
          <ChoicePill key={role} label={role} on={picked.includes(role)} onPress={() => toggleRole(role)} />
        ))}
        <AddChip label="+ Role" onPress={addRole} />
      </View>
      <Txt size={14} color="muted">Pick more than one if they do more.</Txt>
      <Section title="Events they work" />
      <Card style={styles.list}>
        {events.map((event, index) => (
          <PayRow
            key={event.id} first={index === 0} name={event.name} note={showDate(event.date)} entry={pay[event.id]}
            switchLabel={`${event.name} worked`} onChange={(change) => setLine(event.id, change)}
          />
        ))}
        {events.length === 0 && <Txt color="muted" style={styles.none}>No events in this work.</Txt>}
      </Card>
      <Section title="Items they deliver" right={<LinkButton label="+ Item" onPress={newItem} />} />
      <Card style={styles.list}>
        {items.map((item, index) => (
          <PayRow
            key={item.id} first={index === 0} name={item.name} note={deliveryNote(item)} entry={pay[item.id]}
            switchLabel={`Delivers ${item.name}`} onChange={(change) => setLine(item.id, change)}
          />
        ))}
        {items.length === 0 && <Txt color="muted" style={styles.none}>No items in this work yet.</Txt>}
      </Card>
      {delivers.length > 0 && (
        <Txt size={14} color="muted" line={20}>Leave the pay of an item empty if it is part of their event pay.</Txt>
      )}
      {person && <LinkButton center label="Remove from this work" onPress={() => void remove()} />}
    </Screen>
  );
}

type Entry = { on: boolean; amount: number };

/** An event or item with its switch, and the pay once it is on. On a small phone the pay goes under the name. */
function PayRow({ first, name, note, entry, switchLabel, onChange }: {
  first: boolean; name: string; note: string; entry?: Entry; switchLabel: string; onChange: (change: Partial<Entry>) => void;
}) {
  return (
    <View style={[styles.row, !first && styles.line]}>
      <View style={styles.name}>
        <Txt w={700}>{name}</Txt>
        <Txt size={13} color="muted">{note}</Txt>
      </View>
      <View style={styles.pay}>
        {entry?.on && <MoneyBox label={`Pay for ${name}`} value={entry.amount} onChange={(amount) => onChange({ amount })} />}
        <Toggle on={!!entry?.on} label={switchLabel} onPress={() => onChange({ on: !entry?.on })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8 },
  save: { paddingHorizontal: 40 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { paddingVertical: 0 },
  row: {
    minHeight: 66, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4, paddingVertical: 8,
  },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 110 },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 'auto' },
  none: { paddingVertical: 18 },
});
