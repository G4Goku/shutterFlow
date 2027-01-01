import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, notify, openForm, reasonOf } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { AddChip, RemovableChip } from '@/components/RemovableChip';
import { Logo, Screen, Section } from '@/components/Screen';
import { countOf, someOf } from '@/components/Selection';
import { Txt } from '@/components/Txt';
import { exportBackup, pickBackup } from '@/data/backupFile';
import { showDate, toIso } from '@/data/dates';
import { useRows } from '@/data/db';
import { changeSettingList, deletePerson, updatePerson } from '@/data/repository';
import { compareBackup, restoreBackup } from '@/data/restore';
import { PEOPLE, WORK_TYPES, type PersonRow, type WorkTypeRow } from '@/data/rows';
import { useSettings } from '@/data/useSettings';
import { colors } from '@/theme/colors';

const worksAndQuotes = (n: { works: number; quotes: number }) => `${countOf(n.works, 'work')} and ${countOf(n.quotes, 'quote')}`;
const APP = 'What is in the app';
const FILE = 'What is in the file';

export default function Settings() {
  const db = useSQLiteContext();
  const { roles, extraFields, lastBackup } = useSettings();
  const people = useRows<PersonRow>(PEOPLE);
  const types = useRows<WorkTypeRow>(WORK_TYPES);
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
    const { added, already, different, hasChanges } = await compareBackup(db, backup);
    if (!hasChanges) return notify('Nothing to add', 'Everything in this file is already in the app.');
    const names = different.length > 3 ? `${different.slice(0, 2).join(', ')} and ${different.length - 2} more` : different.join(', ');
    openForm({
      title: 'Restore this backup?',
      message: [
        `Saved on ${showDate(toIso(new Date(backup.exportedAt)))}. It adds ${worksAndQuotes(added)}. Nothing in the app is deleted.`,
        already.works + already.quotes > 0 && `${worksAndQuotes(already)} are already here and are not added again.`,
        different.length > 0 && `Not the same in the app and in the file: ${names}.`,
      ].filter(Boolean).join('\n\n'),
      fields: different.length > 0 ? [{ key: 'keep', label: 'For these, keep', kind: 'choice', options: [APP, FILE] }] : [],
      initial: { keep: APP },
      saveLabel: 'Restore',
      onSave: async (values) => {
        const done = await restoreBackup(db, backup, values.keep === FILE);
        notify('Backup restored', `Added ${worksAndQuotes(done.added)}.`);
      },
    });
  };

  return (
    <Screen tab title="Settings">
      <Card style={styles.link} onPress={() => router.push('/types')}>
        <View style={styles.icon}><Icon name="grid" color="primary" /></View>
        <View style={styles.half}>
          <Txt w={700}>Work types</Txt>
          <Txt size={14} color="muted">{someOf(types.map((type) => type.name))}</Txt>
        </View>
        <Icon name="next" size={20} />
      </Card>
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
          Save all your data as one file. It is only on this phone until you save a copy somewhere else. Restore adds what is missing and deletes nothing.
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
  link: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  about: { alignItems: 'center', gap: 8, paddingTop: 12 },
});
