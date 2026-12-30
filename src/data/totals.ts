import { formatIndian } from '@/quote/types';

/** Every amount the app shows is worked out here and never saved. */

const add = <T>(rows: readonly T[], amount: (row: T) => number) => rows.reduce((sum, row) => sum + amount(row), 0);

export const received = (payments: readonly { amount: number }[]) => add(payments, (p) => p.amount);

export const balanceDue = (budget: number, got: number) => Math.max(0, budget - got);

/** How full the ring is, from 0 to 1. */
export const paidPart = (budget: number, got: number) => (budget > 0 ? Math.min(1, Math.max(0, got / budget)) : 0);

type Crew = { agreed: number; paid: number };

export const crewAgreed = (crew: readonly Crew[]) => add(crew, (c) => c.agreed);
export const crewPaid = (crew: readonly Crew[]) => add(crew, (c) => c.paid);
/** Worked out person by person, so paying one too much never hides what another is owed. */
export const crewToPay = (crew: readonly Crew[]) => add(crew, (c) => Math.max(0, c.agreed - c.paid));

export const expensesTotal = (expenses: readonly { amount: number }[]) => add(expenses, (e) => e.amount);

export const yourShare = (budget: number, agreed: number, spent: number) => budget - agreed - spent;

/** The earliest event, today or later, that is not done. */
export function nextEvent<T extends { date: string; is_done: number }>(events: readonly T[], today: string) {
  return events
    .filter((event) => !event.is_done && event.date >= today)
    .reduce<T | undefined>((first, event) => (!first || event.date < first.date ? event : first), undefined);
}

/** What to say when another work already has an event that day. "events" are the ones not done yet. */
export function bookedOn(
  events: readonly { work_id: string; name: string; client: string; date: string }[], date: string, exceptWorkId = '',
) {
  const [first, ...more] = events.filter((event) => event.date === date && event.work_id !== exceptWorkId);
  if (!first) return undefined;
  return `You already have ${first.name}, ${first.client} on this day${more.length > 0 ? `, and ${more.length} more` : ''}.`;
}

/** 120000 -> ₹1,20,000 */
export const rupees = (amount: number) => (amount < 0 ? '-₹' : '₹') + formatIndian(Math.abs(amount));

/** Reads what was typed in a money box. Empty is 0. Twelve digits at most. */
export const toAmount = (text: string) => Number(text.replace(/[^0-9]/g, '').slice(0, 12)) || 0;
