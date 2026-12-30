import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm } from '@/components/FormSheet';
import { HeroPanel } from '@/components/HeroPanel';
import { PillButton } from '@/components/PillButton';
import { Screen, Section } from '@/components/Screen';
import { countOf, SelectMark, useSelection } from '@/components/Selection';
import { PAYMENT_FIELDS, paymentFrom, settleClients } from '@/components/settle';
import { Txt } from '@/components/Txt';
import { CREW_PAY_FOR_WORK, type CrewPay } from '@/data/crewPay';
import { showDate, today } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addPayment, deletePayment, deleteRows, updatePayment } from '@/data/repository';
import { EXPENSES_FOR_WORK, PAYMENTS_FOR_WORK, type ExpenseRow, type PaymentRow } from '@/data/rows';
import { balanceDue, crewAgreed, expensesTotal, paidPart, received, rupees, yourShare } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

export default function Payments() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const payments = useLoadedRows<PaymentRow>(PAYMENTS_FOR_WORK, [id]);
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const expenses = useLoadedRows<ExpenseRow>(EXPENSES_FOR_WORK, [id]);
  const selection = useSelection((payments ?? []).map((payment) => payment.id));
  if (!work || !payments || !crew || !expenses) return <Screen title="Budget and payments" />;

  const got = received(payments);
  const due = balanceDue(work.budget, got);
  const agreed = crewAgreed(crew);
  const spent = expensesTotal(expenses);

  const add = () => openForm({
    title: 'Add installment', fields: PAYMENT_FIELDS, initial: { date: today(), method: 'UPI' },
    onSave: (values) => addPayment(db, id, paymentFrom(values)),
  });
  const remove = async (payment: PaymentRow) => {
    const yes = await confirm({ title: `Delete ${payment.name}?`, message: `${rupees(payment.amount)} goes back to due.`, yes: 'Delete' });
    if (yes) attempt(deletePayment(db, payment.id));
  };
  const edit = (payment: PaymentRow) => openForm({
    title: 'Edit installment', fields: PAYMENT_FIELDS,
    initial: { name: payment.name, amount: String(payment.amount), date: payment.date, method: payment.method },
    onSave: (values) => updatePayment(db, payment.id, paymentFrom(values)),
    onDelete: () => void remove(payment),
  });
  const removePicked = async () => {
    const picked = payments.filter((payment) => selection.has(payment.id));
    const yes = await confirm({
      title: `Delete ${countOf(picked.length, 'installment')}?`, message: `${rupees(received(picked))} goes back to due.`,
      yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'payments', picked.map((payment) => payment.id)));
  };

  return (
    <Screen
      title="Budget and payments" sub={work.client}
      footer={<PillButton icon="plus" label="Add installment" onPress={add} />}
      selection={selection} actions={[{ label: 'Delete', danger: true, onPress: () => void removePicked() }]}
    >
      <HeroPanel label="Balance due" amount={rupees(due)}>
        <View style={styles.track}><View style={[styles.bar, { width: `${paidPart(work.budget, got) * 100}%` }]} /></View>
        <View style={styles.between}>
          <Txt size={14}>{rupees(got)} received</Txt>
          <Txt size={14}>{rupees(work.budget)} budget</Txt>
        </View>
        {due > 0 && (
          <PillButton
            small label="Settle balance" style={styles.settle}
            onPress={() => settleClients(db, [{ id, client: work.client, due }])}
          />
        )}
      </HeroPanel>
      <Section title="Installments received" />
      <Card style={styles.list}>
        {payments.map((payment, index) => (
          <Pressable
            key={payment.id} accessibilityRole="button" accessibilityHint="Edit or delete"
            style={[styles.row, index > 0 && styles.line]} {...selection.bind(payment.id, () => edit(payment))}
          >
            <SelectMark selection={selection} id={payment.id} />
            <View style={styles.fill}>
              <Txt w={700}>{payment.name}</Txt>
              <Txt size={14} color="muted">{showDate(payment.date)}, {payment.method}</Txt>
            </View>
            <Txt size={17} w={700} color="ok">{rupees(payment.amount)}</Txt>
          </Pressable>
        ))}
        {payments.length === 0 && <Txt color="muted" style={styles.none}>Nothing received yet.</Txt>}
      </Card>
      {payments.length > 0 && (
        <Txt size={14} color="muted" line={20}>
          Tap an installment to edit or delete it. Press and hold to select more than one.
        </Txt>
      )}
      <Card style={styles.between}>
        <View style={styles.fill}>
          <Txt w={700}>Your share</Txt>
          <Txt size={14} color="muted">
            After {rupees(agreed)} crew pay{spent > 0 && ` and ${rupees(spent)} expenses`}
          </Txt>
        </View>
        <Txt size={20} w={800}>{rupees(yourShare(work.budget, agreed, spent))}</Txt>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, marginVertical: 10, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  settle: { marginTop: 14 },
  list: { paddingVertical: 0, paddingHorizontal: 16 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  fill: { flex: 1 },
  none: { paddingVertical: 18 },
});
