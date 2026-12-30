import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { MoneyField, TextField } from '@/components/Field';
import { reasonOf } from '@/components/FormSheet';
import { PillButton } from '@/components/PillButton';
import { ErrorLine, Screen } from '@/components/Screen';
import { updateWork } from '@/data/repository';
import type { WorkRow } from '@/data/rows';
import { useSettings } from '@/data/useSettings';
import { useWork } from '@/data/useWork';

export default function EditWork() {
  const { work } = useWork();
  return work ? <Form work={work} /> : <Screen title="" />;
}

function Form({ work }: { work: WorkRow }) {
  const db = useSQLiteContext();
  const { extraFields } = useSettings();
  const [client, setClient] = useState(work.client);
  const [phone, setPhone] = useState(work.phone ?? '');
  const [budget, setBudget] = useState(work.budget);
  const [notes, setNotes] = useState(work.notes);
  const [extra, setExtra] = useState<Record<string, string>>(() => JSON.parse(work.extra_values));
  const [error, setError] = useState('');

  // Fields removed in Settings still show here when this work has a value for them.
  const names = [...new Set([...extraFields, ...Object.keys(extra)])];

  const save = async () => {
    if (!client.trim()) return setError('Add the client name first.');
    try {
      const extraValues = Object.fromEntries(
        Object.entries(extra).map(([name, value]) => [name, value.trim()]).filter(([, value]) => value));
      await updateWork(db, work.id, { client, phone, budget, notes, extraValues });
      router.back();
    } catch (problem) {
      setError(reasonOf(problem));
    }
  };

  return (
    <Screen title="Edit details" sub={work.type_name} footer={<PillButton label="Save" onPress={() => void save()} />}>
      <TextField label="Client name" value={client} onChangeText={setClient} autoCapitalize="words" />
      <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="Optional" keyboardType="phone-pad" />
      <MoneyField label="Budget (₹)" value={budget} onChange={setBudget} />
      {names.map((name) => (
        <TextField
          key={name} label={name} value={extra[name] ?? ''} placeholder="Optional"
          onChangeText={(value) => setExtra({ ...extra, [name]: value })}
        />
      ))}
      <TextField label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline />
      <ErrorLine text={error} />
    </Screen>
  );
}
