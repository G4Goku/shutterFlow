import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, openForm, type FormField, type FormValues } from '@/components/FormSheet';
import { HeroPanel } from '@/components/HeroPanel';
import { PillButton } from '@/components/PillButton';
import { Screen, Section } from '@/components/Screen';
import { countOf, SelectMark, useSelection } from '@/components/Selection';
import { Txt } from '@/components/Txt';
import { showDate, today } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { addExpense, deleteExpense, deleteRows, updateExpense } from '@/data/repository';
import { EXPENSE_TYPES, EXPENSES_FOR_WORK, type ExpenseRow } from '@/data/rows';
import { expensesTotal, rupees, toAmount } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

const FIELDS: FormField[] = [
  { key: 'category', label: 'Type', kind: 'choice', options: EXPENSE_TYPES },
  { key: 'amount', label: 'Amount (₹)', kind: 'money' },
  { key: 'note', label: 'Note', placeholder: 'Optional, like Petrol to Munnar', optional: true },
  { key: 'date', label: 'Date', kind: 'date' },
];
const fromForm = (values: FormValues) => ({
  category: values.category, note: values.note ?? '', amount: toAmount(values.amount), date: values.date,
});

/** What the work cost besides the crew. It comes off "Your share". */
export default function Expenses() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const expenses = useLoadedRows<ExpenseRow>(EXPENSES_FOR_WORK, [id]);
  const selection = useSelection((expenses ?? []).map((expense) => expense.id));
  if (!work || !expenses) return <Screen title="Other expenses" />;

  // The total of each type, in the order of the choices, once there is more than one type.
  const types = EXPENSE_TYPES.map((name) => ({ name, rows: expenses.filter((expense) => expense.category === name) }))
    .filter((type) => type.rows.length > 0);

  const add = () => openForm({
    title: 'Add expense', fields: FIELDS, initial: { category: EXPENSE_TYPES[0], date: today() },
    onSave: (values) => addExpense(db, id, fromForm(values)),
  });
  const remove = async (expense: ExpenseRow) => {
    const yes = await confirm({
      title: 'Delete this expense?', message: `${expense.note || expense.category}, ${rupees(expense.amount)}.`, yes: 'Delete',
    });
    if (yes) attempt(deleteExpense(db, expense.id));
  };
  const edit = (expense: ExpenseRow) => openForm({
    title: 'Edit expense', fields: FIELDS,
    initial: { category: expense.category, amount: String(expense.amount), note: expense.note, date: expense.date },
    onSave: (values) => updateExpense(db, expense.id, fromForm(values)),
    onDelete: () => void remove(expense),
  });

  const removePicked = async () => {
    const picked = expenses.filter((expense) => selection.has(expense.id));
    const yes = await confirm({
      title: `Delete ${countOf(picked.length, 'expense')}?`, message: `${rupees(expensesTotal(picked))} in all.`, yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'expenses', picked.map((expense) => expense.id)));
  };

  return (
    <Screen
      title="Other expenses" sub={work.client} footer={<PillButton icon="plus" label="Add expense" onPress={add} />}
      selection={selection} actions={[{ label: 'Delete', danger: true, onPress: () => void removePicked() }]}
    >
      <HeroPanel label="Total spent" amount={rupees(expensesTotal(expenses))}>
        {types.length > 1 && (
          <View style={styles.types}>
            {types.map((type) => (
              <View key={type.name} style={styles.between}>
                <Txt size={15} color="heroMuted">{type.name}</Txt>
                <Txt size={15} w={700}>{rupees(expensesTotal(type.rows))}</Txt>
              </View>
            ))}
          </View>
        )}
      </HeroPanel>
      <Section title="Expenses" />
      <Card style={styles.list}>
        {expenses.map((expense, index) => (
          <Pressable
            key={expense.id} accessibilityRole="button" accessibilityHint="Edit or delete"
            style={[styles.row, index > 0 && styles.line]} {...selection.bind(expense.id, () => edit(expense))}
          >
            <SelectMark selection={selection} id={expense.id} />
            <View style={styles.fill}>
              <Txt w={700}>{expense.note || expense.category}</Txt>
              <Txt size={14} color="muted">
                {expense.note ? `${expense.category}, ${showDate(expense.date)}` : showDate(expense.date)}
              </Txt>
            </View>
            <Txt size={17} w={700}>{rupees(expense.amount)}</Txt>
          </Pressable>
        ))}
        {expenses.length === 0 && <Txt color="muted" style={styles.none}>No expenses yet.</Txt>}
      </Card>
      <Txt size={14} color="muted" line={20}>
        {expenses.length > 0 && 'Tap an expense to edit or delete it. Press and hold to select more than one. '}Expenses come off your share. They do not change what the client owes.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  types: { gap: 4, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.22)' },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  list: { paddingVertical: 0, paddingHorizontal: 16 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  fill: { flex: 1 },
  none: { paddingVertical: 18 },
});
