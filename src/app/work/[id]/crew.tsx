import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm } from '@/components/FormSheet';
import { ItemPayLine } from '@/components/ItemPayLine';
import { PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { countOf, SelectMark, someOf, useSelection, type SelectAction } from '@/components/Selection';
import { PAYOUT_FIELDS, recordPayout, settlePeople } from '@/components/settle';
import { Txt } from '@/components/Txt';
import {
  CREW_EVENTS_FOR_WORK, CREW_ITEMS_FOR_WORK, CREW_PAY_FOR_WORK, leftToPay, type CrewEventPay, type CrewItemPay, type CrewPay,
} from '@/data/crewPay';
import { showDate } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import { deletePayout, deleteRows, updatePayout } from '@/data/repository';
import { PAYOUTS_FOR_WORK, type PayoutRow } from '@/data/rows';
import { crewAgreed, crewPaid, crewToPay, rupees, toAmount } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

export default function Crew() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const lines = useRows<CrewEventPay>(CREW_EVENTS_FOR_WORK, [id]);
  const items = useRows<CrewItemPay>(CREW_ITEMS_FOR_WORK, [id]);
  const payouts = useRows<PayoutRow>(PAYOUTS_FOR_WORK, [id]);
  const selection = useSelection((crew ?? []).map((person) => person.id));
  if (!work || !crew) return <Screen title="People" />;

  const edit = (crewId?: string) =>
    router.push({ pathname: '/work/[id]/crew-edit', params: crewId ? { id, crew: crewId } : { id } });

  const owedOf = (people: CrewPay[]) =>
    people.map((person) => ({ ...person, left: leftToPay(person) })).filter((person) => person.left > 0);
  const removePayout = async (person: CrewPay, payout: PayoutRow) => {
    const yes = await confirm({
      title: 'Delete this payment?', message: `${rupees(payout.amount)} to ${person.name} on ${showDate(payout.date)}.`, yes: 'Delete',
    });
    if (yes) attempt(deletePayout(db, payout.id));
  };
  const editPayout = (person: CrewPay, payout: PayoutRow) => openForm({
    title: `Payment to ${person.name}`, fields: PAYOUT_FIELDS, initial: { amount: String(payout.amount), date: payout.date },
    onSave: (values) => updatePayout(db, payout.id, person.id, toAmount(values.amount), values.date),
    onDelete: () => void removePayout(person, payout),
  });

  const picked = crew.filter((person) => selection.has(person.id));
  const removePicked = async () => {
    const paid = crewPaid(picked);
    const yes = await confirm({
      title: `Remove ${countOf(picked.length, 'person', 'people')} from this work?`,
      message: `${someOf(picked.map((person) => person.name))}. `
        + (paid ? `What they do here, their pay and the ${rupees(paid)} already paid are deleted from this work.`
          : 'What they do here and their pay are deleted from this work.'),
      yes: 'Remove',
    });
    if (yes) attempt(deleteRows(db, 'crew_work', picked.map((person) => person.id)));
  };
  const actions: SelectAction[] = [
    ...(crewToPay(picked) > 0
      ? [{ label: `Settle ${rupees(crewToPay(picked))}`, onPress: () => settlePeople(db, owedOf(picked), selection.clear) }] : []),
    { label: 'Remove', danger: true, onPress: () => void removePicked() },
  ];

  return (
    <Screen
      title="People" sub={work.client}
      footer={<PillButton icon="plus" label="Add person" onPress={() => edit()} />}
      selection={selection} actions={actions}
    >
      <Card style={styles.person}>
        <View style={styles.totals}>
          <Total label="Agreed" value={crewAgreed(crew)} color="ink" />
          <Total label="Paid" value={crewPaid(crew)} color="ok" />
          <Total label="To pay" value={crewToPay(crew)} color="due" />
        </View>
        {crewToPay(crew) > 0 && (
          <PillButton small kind="quiet" label="Settle all" onPress={() => settlePeople(db, owedOf(crew))} />
        )}
      </Card>
      {crew.map((person) => {
        const left = leftToPay(person);
        const paid = payouts.filter((payout) => payout.crew_work_id === person.id);
        const row = selection.bind(person.id, () => edit(person.id));
        // While selecting, the whole card is one button. Otherwise only its top row is.
        return (
          <Card key={person.id} {...(selection.active && row)}>
            <View style={[styles.person, selection.active && styles.still]}>
              <Pressable accessibilityRole="button" accessibilityHint="Edit their work and pay" style={styles.head} {...row}>
                <SelectMark selection={selection} id={person.id} />
                {!selection.active && (
                  <View style={styles.initial}>
                    <Txt w={800} color="primary" maxFontSizeMultiplier={1.2}>{[...person.name][0]?.toUpperCase()}</Txt>
                  </View>
                )}
                <View style={styles.fill}>
                  <Txt w={700}>{person.name}</Txt>
                  <Txt size={14} color="muted">{person.role}</Txt>
                </View>
                <View style={styles.right}>
                  {person.agreed + person.paid > 0 ? (
                    <>
                      <Txt w={700} color={left ? 'due' : 'ok'}>{left ? `${rupees(left)} left` : 'Paid'}</Txt>
                      <Txt size={13} color="muted">{rupees(person.paid)} of {rupees(person.agreed)}</Txt>
                    </>
                  ) : <Txt size={14} color="muted">No pay</Txt>}
                </View>
              </Pressable>
              <View style={styles.lines}>
                {lines.filter((line) => line.crew_work_id === person.id).map((line) => (
                  <View key={line.event_id} style={styles.line}>
                    <Txt size={15} color="muted" style={styles.shrink}>{line.name}</Txt>
                    <Txt size={15} w={700}>{rupees(line.pay)}</Txt>
                  </View>
                ))}
                {items.filter((item) => item.crew_work_id === person.id).map((item) => (
                  <ItemPayLine key={item.item_id} item={item} />
                ))}
              </View>
              {paid.length > 0 && (
                <View style={styles.lines}>
                  {paid.map((payout) => (
                    <Pressable
                      key={payout.id} accessibilityRole="button" accessibilityHint="Edit or delete this payment"
                      onPress={() => editPayout(person, payout)} style={[styles.line, styles.payout]}
                    >
                      <Txt size={15} color="muted">
                        Paid {showDate(payout.date)}  <Txt size={14} w={700} color="primary">Edit</Txt>
                      </Txt>
                      <Txt size={15} w={700} color="ok">{rupees(payout.amount)}</Txt>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.buttons}>
                <PillButton small kind="outline" label="Edit" style={styles.grow} onPress={() => edit(person.id)} />
                {left > 0 && (
                  <PillButton
                    small kind="quiet" label="Record payment" style={styles.grow} onPress={() => recordPayout(db, person, left)}
                  />
                )}
              </View>
            </View>
          </Card>
        );
      })}
      {crew.length === 0 && <Txt color="muted" style={styles.none}>No one added yet.</Txt>}
      {crew.length > 1 && <Txt size={14} color="muted">Press and hold a name to select more than one.</Txt>}
    </Screen>
  );
}

function Total({ label, value, color }: { label: string; value: number; color: 'ink' | 'ok' | 'due' }) {
  return (
    <View style={styles.shrink}>
      <Txt size={13} color="muted">{label}</Txt>
      <Txt size={18} w={800} color={color} numberOfLines={1} adjustsFontSizeToFit>{rupees(value)}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  person: { gap: 12 },
  still: { pointerEvents: 'none' },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  initial: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  right: { alignItems: 'flex-end' },
  lines: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  payout: { minHeight: 48, alignItems: 'center' },
  shrink: { flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: 10 },
  none: { padding: 20, textAlign: 'center' },
});
