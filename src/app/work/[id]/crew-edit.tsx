import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Choices } from '@/components/ChoicePill';
import { MoneyBox, TextField } from '@/components/Field';
import { attempt, confirm, reasonOf } from '@/components/FormSheet';
import { LinkButton, PillButton } from '@/components/PillButton';
import { ErrorLine, Screen, Section, TotalFooter } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { CREW_EVENTS_FOR_WORK, CREW_PAY_FOR_WORK, type CrewEventPay, type CrewPay } from '@/data/crewPay';
import { showDate } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addCrew, deleteCrew, updateCrew } from '@/data/repository';
import { EVENTS_FOR_WORK, PEOPLE, sameName, type EventRow, type PersonRow, type WorkRow } from '@/data/rows';
import { rupees } from '@/data/totals';
import { useSettings } from '@/data/useSettings';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

/** Adds a person to a work, or with ?crew=<id> changes their events and pay. */
export default function CrewEdit() {
  const { crew: crewId } = useLocalSearchParams<{ crew?: string }>();
  const { id, work } = useWork();
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const events = useLoadedRows<EventRow>(EVENTS_FOR_WORK, [id]);
  const lines = useLoadedRows<CrewEventPay>(CREW_EVENTS_FOR_WORK, [id]);
  const people = useLoadedRows<PersonRow>(PEOPLE);
  const { roles } = useSettings();
  if (!work || !crew || !events || !lines || !people || (crewId && !crew.some((entry) => entry.id === crewId))) {
    return <Screen title={crewId ? 'Events and pay' : 'Add person'} />;
  }
  return (
    <Form
      work={work} events={events} roles={roles} person={crew.find((entry) => entry.id === crewId)}
      lines={lines.filter((line) => line.crew_work_id === crewId)}
      people={people.filter((entry) => !crew.some((there) => there.person_id === entry.id))}
    />
  );
}

type Props = {
  work: WorkRow; events: EventRow[]; roles: string[]; person?: CrewPay; lines: CrewEventPay[]; people: PersonRow[];
};

function Form({ work, events, roles, person, lines, people }: Props) {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [picked, setPicked] = useState(person?.role);
  const [pay, setPay] = useState<Record<string, { on: boolean; amount: number }>>(() =>
    Object.fromEntries(lines.map((line) => [line.event_id, { on: true, amount: line.pay }])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const role = picked ?? roles[0] ?? 'Crew';
  const shownRoles = roles.includes(role) ? roles : [...roles, role];
  const on = events.filter((event) => pay[event.id]?.on);
  const total = on.reduce((sum, event) => sum + pay[event.id].amount, 0);
  const setEvent = (id: string, change: Partial<{ on: boolean; amount: number }>) => {
    setError('');
    setPay((old) => ({ ...old, [id]: { ...(old[id] ?? { on: false, amount: 0 }), ...change } }));
  };

  const pickPerson = (picked: string) => {
    const saved = people.find((entry) => entry.name === picked);
    setError('');
    setName(picked);
    setPhone(saved?.phone ?? '');
    if (saved?.role) setPicked(saved.role);
  };

  const save = async () => {
    if (!person && !name.trim()) return setError('Add the name first.');
    if (on.length === 0) return setError('Switch on each event this person works.');
    const missing = on.find((event) => !pay[event.id].amount);
    if (missing) return setError(`Add the pay for ${missing.name}.`);
    if (person && total < person.paid) {
      return setError(`${rupees(person.paid)} is already paid. The total cannot be less.`);
    }
    const input = { role, pay: on.map((event) => ({ eventId: event.id, pay: pay[event.id].amount })) };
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
        ? `Their events, pay and the ${rupees(person.paid)} already paid are deleted from this work.`
        : 'Their events and pay are deleted from this work.',
      yes: 'Remove',
    });
    if (!yes) return;
    router.back();
    attempt(deleteCrew(db, person.id));
  };

  return (
    <Screen
      title={person?.name ?? 'Add person'} sub={person ? `Events and pay, ${work.client}` : work.client}
      footer={
        <View style={styles.footer}>
          <ErrorLine text={error} />
          <TotalFooter label={`Total for ${on.length === 1 ? '1 event' : `${on.length} events`}`} total={rupees(total)}>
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
            label="Name" value={name} placeholder="Who worked" autoCapitalize="words"
            onChangeText={(text) => {
              setError('');
              setName(text);
            }}
          />
          <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="Optional" keyboardType="phone-pad" />
        </>
      )}
      <Section title="Role" />
      <Choices options={shownRoles} value={role} onPick={setPicked} />
      <Section title="Events worked and pay" />
      <Card style={styles.list}>
        {events.map((event, index) => {
          const entry = pay[event.id];
          return (
            <View key={event.id} style={[styles.row, index > 0 && styles.line]}>
              <View style={styles.fill}>
                <Txt w={700}>{event.name}</Txt>
                <Txt size={13} color="muted">{showDate(event.date)}</Txt>
              </View>
              {entry?.on && (
                <MoneyBox
                  label={`Pay for ${event.name}`} value={entry.amount}
                  onChange={(amount) => setEvent(event.id, { amount })}
                />
              )}
              <Toggle on={!!entry?.on} label={`${event.name} worked`} onPress={() => setEvent(event.id, { on: !entry?.on })} />
            </View>
          );
        })}
        {events.length === 0 && <Txt color="muted" style={styles.none}>Add an event to this work first.</Txt>}
      </Card>
      {person && <LinkButton center label="Remove from this work" onPress={() => void remove()} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8 },
  save: { paddingHorizontal: 40 },
  list: { paddingVertical: 0 },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  fill: { flex: 1 },
  none: { paddingVertical: 18 },
});
