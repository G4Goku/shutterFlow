import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm, type FormField, type FormValues } from '@/components/FormSheet';
import { HeroPanel } from '@/components/HeroPanel';
import { PillButton } from '@/components/PillButton';
import { Screen, Section } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { CREW_PAY_FOR_WORK, type CrewPay } from '@/data/crewPay';
import { showDate, today } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addPayment, deletePayment, updatePayment } from '@/data/repository';
import { EXPENSES_FOR_WORK, METHODS, PAYMENTS_FOR_WORK, type ExpenseRow, type PaymentRow } from '@/data/rows';
import { balanceDue, crewAgreed, expensesTotal, paidPart, received, rupees, toAmount, yourShare } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

const FIELDS: FormField[] = [
  { key: 'name', label: 'Name', placeholder: 'Like Advance' },
  { key: 'amount', label: 'Amount (₹)', kind: 'money' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'method', label: 'Paid by', kind: 'choice', options: METHODS },
];
const fromForm = (values: FormValues) => ({
  name: values.name, amount: toAmount(values.amount), date: values.date, method: values.method,
});

export default function Payments() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const payments = useLoadedRows<PaymentRow>(PAYMENTS_FOR_WORK, [id]);
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const expenses = useLoadedRows<ExpenseRow>(EXPENSES_FOR_WORK, [id]);
  if (!work || !payments || !crew || !expenses) return <Screen title="Budget and payments" />;

  const got = received(payments);
  const agreed = crewAgreed(crew);
  const spent = expensesTotal(expenses);

  const add = () => openForm({
    title: 'Add installment', fields: FIELDS, initial: { date: today(), method: 'UPI' },
    onSave: (values) => addPayment(db, id, fromForm(values)),
  });
  const remove = async (payment: PaymentRow) => {
    const yes = await confirm({ title: `Delete ${payment.name}?`, message: `${rupees(payment.amount)} goes back to due.`, yes: 'Delete' });
    if (yes) attempt(deletePayment(db, payment.id));
  };
  const edit = (payment: PaymentRow) => openForm({
    title: 'Edit installment', fields: FIELDS,
    initial: { name: payment.name, amount: String(payment.amount), date: payment.date, method: payment.method },
    onSave: (values) => updatePayment(db, payment.id, fromForm(values)),
    onDelete: () => void remove(payment),
  });

  return (
    <Screen
      title="Budget and payments" sub={work.client}
      footer={<PillButton icon="plus" label="Add installment" onPress={add} />}
    >
      <HeroPanel label="Balance due" amount={rupees(balanceDue(work.budget, got))}>
        <View style={styles.track}><View style={[styles.bar, { width: `${paidPart(work.budget, got) * 100}%` }]} /></View>
        <View style={styles.between}>
          <Txt size={14}>{rupees(got)} received</Txt>
          <Txt size={14}>{rupees(work.budget)} budget</Txt>
        </View>
      </HeroPanel>
      <Section title="Installments received" />
      <Card style={styles.list}>
        {payments.map((payment, index) => (
          <Pressable
            key={payment.id} accessibilityRole="button" accessibilityHint="Edit or delete" onPress={() => edit(payment)}
            style={[styles.row, index > 0 && styles.line]}
          >
            <View style={styles.fill}>
              <Txt w={700}>{payment.name}</Txt>
              <Txt size={14} color="muted">{showDate(payment.date)}, {payment.method}</Txt>
            </View>
            <Txt size={17} w={700} color="ok">{rupees(payment.amount)}</Txt>
          </Pressable>
        ))}
        {payments.length === 0 && <Txt color="muted" style={styles.none}>Nothing received yet.</Txt>}
      </Card>
      {payments.length > 0 && <Txt size={14} color="muted">Tap an installment to edit or delete it.</Txt>}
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
  list: { paddingVertical: 0, paddingHorizontal: 16 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  fill: { flex: 1 },
  none: { paddingVertical: 18 },
});
