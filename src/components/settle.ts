import type { SQLiteDatabase } from 'expo-sqlite';

import { today } from '@/data/dates';
import { addPayment, addPayout, settleCrew, settleWorks } from '@/data/repository';
import { METHODS } from '@/data/rows';
import { rupees, toAmount } from '@/data/totals';

import { openForm, type FormField, type FormValues } from './FormSheet';

/** The sheets that record money from a client or to the crew, opened from more than one screen. */

const DATE: FormField = { key: 'date', label: 'Date', kind: 'date' };
const METHOD: FormField = { key: 'method', label: 'Paid by', kind: 'choice', options: METHODS };

export const PAYMENT_FIELDS: FormField[] = [
  { key: 'name', label: 'Name', placeholder: 'Like Advance' }, { key: 'amount', label: 'Amount (₹)', kind: 'money' }, DATE, METHOD,
];
export const paymentFrom = (values: FormValues) => ({
  name: values.name, amount: toAmount(values.amount), date: values.date, method: values.method,
});
export const PAYOUT_FIELDS: FormField[] = [{ key: 'amount', label: 'Amount (₹)', kind: 'money' }, DATE];

/** Starts with all that is due. It can be changed to a part of it. */
export const recordPayment = (db: SQLiteDatabase, work: { id: string; client: string }, due: number) => openForm({
  title: `Payment from ${work.client}`, fields: PAYMENT_FIELDS,
  initial: { name: 'Balance', amount: String(due), date: today(), method: 'UPI' },
  onSave: (values) => addPayment(db, work.id, paymentFrom(values)),
});

export const recordPayout = (db: SQLiteDatabase, person: { id: string; name: string }, left: number) => openForm({
  title: `Pay ${person.name}`, fields: PAYOUT_FIELDS, initial: { amount: String(left), date: today() },
  onSave: (values) => addPayout(db, person.id, toAmount(values.amount), values.date),
});

/** One payment for each work, of all that its client owes. */
export function settleClients(db: SQLiteDatabase, works: { id: string; client: string; due: number }[]) {
  const total = rupees(works.reduce((sum, work) => sum + work.due, 0));
  openForm({
    title: works.length === 1 ? 'Settle balance' : 'Settle everything',
    message: works.length === 1
      ? `Records ${total} from ${works[0].client}. Nothing is due after this.`
      : `Records ${total} in all, the full balance of ${works.length} works. Nothing is due after this.`,
    fields: [DATE, METHOD], initial: { date: today(), method: 'UPI' }, saveLabel: `Settle ${total}`,
    onSave: ({ date, method }) => settleWorks(db, works.map((work) => work.id), date, method),
  });
}

/** One payment for each person in each work, of all that is left. "crew" has one entry for each work. */
export function settlePeople(
  db: SQLiteDatabase, crew: { id: string; name: string; person_id: string; left: number }[], done?: () => void,
) {
  const total = rupees(crew.reduce((sum, entry) => sum + entry.left, 0));
  const people = new Set(crew.map((entry) => entry.person_id)).size;
  openForm({
    title: people === 1 ? `Settle ${crew[0].name}` : 'Settle everyone',
    message: people === 1
      ? `Records ${total} paid to ${crew[0].name}. Nothing is left to pay after this.`
      : `Records ${total} in all, paid to ${people} people. Nothing is left to pay them after this.`,
    fields: [DATE], initial: { date: today() }, saveLabel: `Settle ${total}`,
    onSave: async ({ date }) => {
      await settleCrew(db, crew.map((entry) => entry.id), date);
      done?.();
    },
  });
}
