import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, notify, openForm, reasonOf } from '@/components/FormSheet';
import { PillButton } from '@/components/PillButton';
import { AddChip, RemovableChip } from '@/components/RemovableChip';
import { Logo, Screen, Section } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { restoreBackup } from '@/data/backup';
import { exportBackup, pickBackup } from '@/data/backupFile';
import { showDate, toIso } from '@/data/dates';
import { useRows } from '@/data/db';
import { changeSettingList, deletePerson, updatePerson } from '@/data/repository';
import { PEOPLE, type PersonRow } from '@/data/rows';
import { useSettings } from '@/data/useSettings';

export default function Settings() {
  const db = useSQLiteContext();
  const { roles, extraFields, lastBackup } = useSettings();
  const people = useRows<PersonRow>(PEOPLE);
  const [busy, setBusy] = useState(false);

  const addName = (title: string, placeholder: string, key: 'roles' | 'extra_fields') => openForm({
    title, fields: [{ key: 'name', label: 'Name', placeholder }],
    onSave: (values) => changeSettingList(db, key, (list) => [...list, values.name]),
  });
  const removeName = (key: 'roles' | 'extra_fields', name: string) =>
    attempt(changeSettingList(db, key, (list) => list.filter((old) => old !== name)));

  const removePerson = async (person: PersonRow) => {
    if (await confirm({ title: `Delete ${person.name}?`, yes: 'Delete' })) attempt(deletePerson(db, person.id));
  };
  const editPerson = (person: PersonRow) => openForm({
    title: 'Edit person',
    fields: [{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone', kind: 'phone', placeholder: 'Optional', optional: true }],
    initial: { name: person.name, phone: person.phone ?? '' },
    onSave: (values) => updatePerson(db, person.id, { name: values.name, phone: values.phone }),
    onDelete: () => void removePerson(person),
  });

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } catch (error) {
      notify('Not done', reasonOf(error));
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    const backup = await pickBackup();
    if (!backup) return;
    const { works, quotes } = backup.tables;
    const yes = await confirm({
      title: 'Restore this backup?',
      message: `Saved on ${showDate(toIso(new Date(backup.exportedAt)))}, with ${works.length} works and ${quotes.length} quotes. `
        + 'It replaces everything in the app now.',
      yes: 'Restore',
    });
    if (!yes) return;
    await restoreBackup(db, backup);
    notify('Backup restored', 'All your data is back.');
  };

  return (
    <Screen tab title="Settings">
      <Chips title="Crew roles">
        {roles.map((role) => <RemovableChip key={role} label={role} onRemove={() => removeName('roles', role)} />)}
        <AddChip label="+ Role" onPress={() => addName('Add crew role', 'Like Drone', 'roles')} />
      </Chips>
      <Chips title="Extra fields in a new work">
        {extraFields.map((name) => (
          <RemovableChip key={name} label={name} onRemove={() => removeName('extra_fields', name)} />
        ))}
        <AddChip label="+ Field" onPress={() => addName('Add extra field', 'Like Album size', 'extra_fields')} />
      </Chips>
      {people.length > 0 && (
        <Chips title="Saved people">
          {people.map((person) => (
            <RemovableChip
              key={person.id} label={person.name} onPress={() => editPerson(person)}
              onRemove={() => void removePerson(person)}
            />
          ))}
        </Chips>
      )}
      <Card style={styles.card}>
        <Section title="Backup file" />
        <Txt size={14} color="muted" line={20}>
          Save or restore all your data as one file. It is only on this phone until you save a copy somewhere else.
        </Txt>
        <Txt size={14} w={600} color={lastBackup ? 'ink' : 'due'}>
          {lastBackup ? `Last backup: ${showDate(lastBackup)}` : 'No backup yet'}
        </Txt>
        <View style={styles.buttons}>
          <PillButton small kind="outline" label="Restore" disabled={busy} style={styles.half} onPress={() => void run(restore)} />
          <PillButton
            small kind="quiet" label="Export" disabled={busy} style={styles.half}
            onPress={() => void run(() => exportBackup(db))}
          />
        </View>
      </Card>
      <View style={styles.about}>
        <Logo size={96} />
        <Txt size={14} color="muted">ZF ADMIN, version {Constants.expoConfig?.version}</Txt>
      </View>
    </Screen>
  );
}

function Chips({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={styles.card}>
      <Section title={title} />
      <View style={styles.chips}>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  about: { alignItems: 'center', gap: 8, paddingTop: 12 },
});
