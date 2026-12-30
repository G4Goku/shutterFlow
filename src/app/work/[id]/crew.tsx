import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm, type FormField } from '@/components/FormSheet';
import { PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { CREW_EVENTS_FOR_WORK, CREW_PAY_FOR_WORK, leftToPay, type CrewEventPay, type CrewPay } from '@/data/crewPay';
import { showDate, today } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import { addPayout, deletePayout, updatePayout } from '@/data/repository';
import { PAYOUTS_FOR_WORK, type PayoutRow } from '@/data/rows';
import { crewAgreed, crewPaid, crewToPay, rupees, toAmount } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

const PAY_FIELDS: FormField[] = [
  { key: 'amount', label: 'Amount (₹)', kind: 'money' },
  { key: 'date', label: 'Date', kind: 'date' },
];

export default function Crew() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const lines = useRows<CrewEventPay>(CREW_EVENTS_FOR_WORK, [id]);
  const payouts = useRows<PayoutRow>(PAYOUTS_FOR_WORK, [id]);
  if (!work || !crew) return <Screen title="People worked" />;

  const edit = (crewId?: string) =>
    router.push({ pathname: '/work/[id]/crew-edit', params: crewId ? { id, crew: crewId } : { id } });

  const pay = (person: CrewPay) => openForm({
    title: `Pay ${person.name}`, fields: PAY_FIELDS, initial: { amount: String(leftToPay(person)), date: today() },
    onSave: (values) => addPayout(db, person.id, toAmount(values.amount), values.date),
  });
  const removePayout = async (person: CrewPay, payout: PayoutRow) => {
    const yes = await confirm({
      title: 'Delete this payment?', message: `${rupees(payout.amount)} to ${person.name} on ${showDate(payout.date)}.`, yes: 'Delete',
    });
    if (yes) attempt(deletePayout(db, payout.id));
  };
  const editPayout = (person: CrewPay, payout: PayoutRow) => openForm({
    title: `Payment to ${person.name}`, fields: PAY_FIELDS, initial: { amount: String(payout.amount), date: payout.date },
    onSave: (values) => updatePayout(db, payout.id, person.id, toAmount(values.amount), values.date),
    onDelete: () => void removePayout(person, payout),
  });

  return (
    <Screen
      title="People worked" sub={work.client}
      footer={<PillButton icon="plus" label="Add person" onPress={() => edit()} />}
    >
      <Card style={styles.totals}>
        <Total label="Agreed" value={crewAgreed(crew)} color="ink" />
        <Total label="Paid" value={crewPaid(crew)} color="ok" />
        <Total label="To pay" value={crewToPay(crew)} color="due" />
      </Card>
      {crew.map((person) => {
        const left = leftToPay(person);
        const paid = payouts.filter((payout) => payout.crew_work_id === person.id);
        return (
          <Card key={person.id} style={styles.person}>
            <View style={styles.head}>
              <View style={styles.initial}>
                <Txt w={800} color="primary" maxFontSizeMultiplier={1.2}>{[...person.name][0]?.toUpperCase()}</Txt>
              </View>
              <View style={styles.fill}>
                <Txt w={700}>{person.name}</Txt>
                <Txt size={14} color="muted">{person.role}</Txt>
              </View>
              <View style={styles.right}>
                <Txt w={700} color={left ? 'due' : 'ok'}>{left ? `${rupees(left)} left` : 'Paid'}</Txt>
                <Txt size={13} color="muted">{rupees(person.paid)} of {rupees(person.agreed)}</Txt>
              </View>
            </View>
            <View style={styles.lines}>
              {lines.filter((line) => line.crew_work_id === person.id).map((line) => (
                <View key={line.event_id} style={styles.line}>
                  <Txt size={15} color="muted" style={styles.shrink}>{line.name}</Txt>
                  <Txt size={15} w={700}>{rupees(line.pay)}</Txt>
                </View>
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
              <PillButton small kind="outline" label="Edit events" style={styles.fill} onPress={() => edit(person.id)} />
              {left > 0 && (
                <PillButton small kind="quiet" label="Record payment" style={styles.fill} onPress={() => pay(person)} />
              )}
            </View>
          </Card>
        );
      })}
      {crew.length === 0 && <Txt color="muted" style={styles.none}>No one added yet.</Txt>}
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
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16 },
  person: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  initial: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  right: { alignItems: 'flex-end' },
  lines: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  payout: { minHeight: 48, alignItems: 'center' },
  shrink: { flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: 10 },
  none: { padding: 20, textAlign: 'center' },
});
